import { timingSafeEqual } from 'node:crypto'
import { ROUTES, type SessionUser } from '@pawnly/core'
import type { FastifyInstance, FastifyReply } from 'fastify'
import type { Db } from '../../db'
import { AppError } from '../../plugins/errors'
import { defineRoute } from '../../plugins/routes'
import { newOidcAttempt, type OidcClaims, type OidcProvider } from './oidc'
import { createSession, endUserSessions, newSecret, sha256 } from './sessions'
import { normalizeEmail } from './users'

/**
 * Login com o Google por OIDC (authorization code + PKCE):
 *
 * 1. `start` guarda a transação (`state`, `nonce`, `code_verifier`) e manda o
 *    navegador ao provedor, com o `state` também num cookie HttpOnly.
 * 2. `callback` exige o cookie igual ao `state`, troca o código, valida o ID
 *    token e resolve a conta. Volta para a web com um código de uso único de
 *    60 segundos; o token de sessão nunca passa por URL.
 * 3. `finish` troca esse código pela sessão.
 *
 * Todo erro do caminho de volta redireciona para `/app/entrar?erro=...`, sem sessão.
 */

const PROVIDER = 'google'
const STATE_COOKIE = 'pawnly_oauth'
const COOKIE_PATH = '/v1/auth/google'
const TX_TTL_MS = 10 * 60 * 1000
const HANDOFF_TTL_MS = 60 * 1000

type CallbackError = 'google' | 'sem_conta' | 'email_nao_verificado'

export async function deleteExpiredOauth(db: Db, now: Date): Promise<void> {
  await db.query('DELETE FROM oauth_tx WHERE expires_at <= $1', [now.toISOString()])
  await db.query('DELETE FROM oauth_handoff WHERE expires_at <= $1', [now.toISOString()])
}

function sameSecret(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

/**
 * A conta de quem voltou do provedor (DA-08). Achou a identidade: entra. Não
 * achou e existe conta com esse e-mail: o Google assume a conta (liga a
 * identidade, apaga a senha e encerra as sessões antigas; o progresso fica).
 * Não achou conta: cria se a pessoa marcou "Tenho 13 anos ou mais", senão `null`.
 */
async function resolveAccount(
  db: Db,
  claims: OidcClaims & { email: string },
  age13: boolean,
  now: Date,
): Promise<{ user: SessionUser; created: boolean } | null> {
  const email = normalizeEmail(claims.email)
  return db.transaction(async (tx) => {
    const known = await tx.query<{ id: string; email: string }>(
      `SELECT u.id, u.email FROM identities i JOIN users u ON u.id = i.user_id
       WHERE i.provider = $1 AND i.subject = $2`,
      [PROVIDER, claims.sub],
    )
    if (known.rows[0]) return { user: known.rows[0], created: false }

    const link = (userId: string) =>
      tx.query('INSERT INTO identities (provider, subject, user_id, created_at) VALUES ($1, $2, $3, $4)', [
        PROVIDER,
        claims.sub,
        userId,
        now.toISOString(),
      ])

    const existing = await tx.query<{ id: string; email: string }>('SELECT id, email FROM users WHERE email = $1', [
      email,
    ])
    const account = existing.rows[0]
    if (account) {
      await link(account.id)
      await tx.query('UPDATE users SET password_hash = NULL WHERE id = $1', [account.id])
      await endUserSessions(tx, account.id)
      return { user: account, created: false }
    }

    if (!age13) return null
    const inserted = await tx.query<{ id: string }>(
      'INSERT INTO users (email, password_hash, created_at) VALUES ($1, NULL, $2) RETURNING id',
      [email, now.toISOString()],
    )
    const id = (inserted.rows[0] as { id: string }).id
    await link(id)
    return { user: { id, email }, created: true }
  })
}

export default async function googleRoutes(app: FastifyInstance, provider: OidcProvider | null): Promise<void> {
  const { db, clock, config } = app.deps
  const origin = config.publicOrigin
  const redirectUri = `${origin}${ROUTES.authGoogleCallback.url}`
  const secure = origin.startsWith('https://')

  const backToSignIn = (reply: FastifyReply, error: CallbackError) => {
    reply.clearCookie(STATE_COOKIE, { path: COOKIE_PATH })
    return reply.redirect(`${origin}/app/entrar?erro=${error}`, 302)
  }

  defineRoute(app, ROUTES.authGoogleStart, async (request, reply) => {
    if (!provider) throw new AppError(404, 'not_found', 'google sign-in is not configured')
    const attempt = await newOidcAttempt()
    let url: string
    try {
      url = await provider.authorizationUrl({
        redirectUri,
        state: attempt.state,
        nonce: attempt.nonce,
        codeChallenge: attempt.codeChallenge,
      })
    } catch (error) {
      request.log.warn({ err: error }, 'google: the provider is not answering')
      return backToSignIn(reply, 'google')
    }
    const now = clock()
    await db.query(
      `INSERT INTO oauth_tx (state_hash, nonce, code_verifier, age13, return_to, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        sha256(attempt.state),
        attempt.nonce,
        attempt.codeVerifier,
        request.query.age13 === '1',
        request.query.returnTo,
        new Date(now.getTime() + TX_TTL_MS).toISOString(),
      ],
    )
    reply.setCookie(STATE_COOKIE, attempt.state, {
      path: COOKIE_PATH,
      httpOnly: true,
      sameSite: 'lax',
      secure,
      maxAge: TX_TTL_MS / 1000,
    })
    return reply.redirect(url, 302)
  })

  defineRoute(app, ROUTES.authGoogleCallback, async (request, reply) => {
    if (!provider) return backToSignIn(reply, 'google')
    const { code, state } = request.query
    const cookieState = request.cookies[STATE_COOKIE]
    if (!state || !cookieState || !sameSecret(state, cookieState)) return backToSignIn(reply, 'google')

    // A transação vale uma vez só: sai do banco agora, dê certo ou não.
    const now = clock()
    const taken = await db.query<{ nonce: string; code_verifier: string; age13: boolean; return_to: string }>(
      `DELETE FROM oauth_tx WHERE state_hash = $1 AND expires_at > $2
       RETURNING nonce, code_verifier, age13, return_to`,
      [sha256(state), now.toISOString()],
    )
    const tx = taken.rows[0]
    if (!tx || !code) return backToSignIn(reply, 'google')

    let claims: OidcClaims
    try {
      const query = request.url.includes('?') ? request.url.slice(request.url.indexOf('?')) : ''
      claims = await provider.exchange({
        callbackUrl: `${redirectUri}${query}`,
        state,
        nonce: tx.nonce,
        codeVerifier: tx.code_verifier,
      })
    } catch (error) {
      request.log.warn({ err: error }, 'google: the code exchange failed')
      return backToSignIn(reply, 'google')
    }
    const email = claims.email
    if (!claims.emailVerified || !email) return backToSignIn(reply, 'email_nao_verificado')

    let account: Awaited<ReturnType<typeof resolveAccount>>
    try {
      account = await resolveAccount(db, { ...claims, email }, tx.age13, now)
    } catch (error) {
      // Duas voltas da mesma pessoa ao mesmo tempo: uma delas perde a corrida e tenta de novo pela tela.
      request.log.warn({ err: error }, 'google: could not resolve the account')
      return backToSignIn(reply, 'google')
    }
    if (!account) return backToSignIn(reply, 'sem_conta')

    const handoff = newSecret()
    await db.query('INSERT INTO oauth_handoff (code_hash, user_id, created, expires_at) VALUES ($1, $2, $3, $4)', [
      sha256(handoff),
      account.user.id,
      account.created,
      new Date(now.getTime() + HANDOFF_TTL_MS).toISOString(),
    ])
    reply.clearCookie(STATE_COOKIE, { path: COOKIE_PATH })
    const back = new URLSearchParams({ code: handoff, returnTo: tx.return_to })
    return reply.redirect(`${origin}/app/conta/retorno?${back.toString()}`, 302)
  })

  defineRoute(app, ROUTES.authGoogleFinish, async (request) => {
    const now = clock()
    // Uso único: o código sai do banco na mesma consulta que o confere.
    const taken = await db.query<{ user_id: string; created: boolean }>(
      'DELETE FROM oauth_handoff WHERE code_hash = $1 AND expires_at > $2 RETURNING user_id, created',
      [sha256(request.body.code), now.toISOString()],
    )
    const handoff = taken.rows[0]
    const found = handoff
      ? await db.query<{ id: string; email: string }>('SELECT id, email FROM users WHERE id = $1', [handoff.user_id])
      : null
    const user = found?.rows[0]
    if (!handoff || !user) throw new AppError(401, 'invalid_code', 'invalid or expired code')
    const session = await createSession(db, user, now)
    return { ...session, created: handoff.created }
  })
}
