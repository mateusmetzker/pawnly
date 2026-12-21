import cookie from '@fastify/cookie'
import { loginGate, ROUTES, type SessionUser } from '@pawnly/core'
import type { FastifyInstance } from 'fastify'
import { isUniqueViolation } from '../../db'
import { AppError } from '../../plugins/errors'
import { defineRoute } from '../../plugins/routes'
import googleRoutes, { deleteExpiredOauth } from './google'
import { type OidcProvider, openidProvider } from './oidc'
import { hashPassword, verifyPassword } from './passwords'
import { noContent } from './reply'
import { bearerToken, createSession, deleteExpiredSessions, endSession } from './sessions'
import { clearThrottle, deleteIdleThrottles, readThrottle, recordFailure, throttleKey } from './throttle'
import { normalizeEmail } from './users'

/**
 * Contas: cadastro, login, logout e Google (AUTH-01..07).
 *
 * Nenhuma resposta diz se um e-mail tem conta: o cadastro repetido e o login
 * errado respondem sempre a mesma coisa, e o argon2 roda nos dois caminhos.
 */
export default async function authRoutes(app: FastifyInstance): Promise<void> {
  const { db, clock, config } = app.deps
  // Com provedor injetado (testes) vale ele; senão, o de `config.google`. Sem nenhum, o Google fica desligado (DA-21).
  const provider: OidcProvider | null =
    (app.deps.oidc as OidcProvider | undefined) ??
    (config.google ? openidProvider(config.google, config.oidcAllowInsecure) : null)

  await app.register(cookie)

  app.addMaintenanceTask('auth: sessões, transações do Google e bloqueios vencidos', async () => {
    const now = clock()
    await deleteExpiredSessions(db, now)
    await deleteExpiredOauth(db, now)
    await deleteIdleThrottles(db, now)
  })

  defineRoute(app, ROUTES.authProviders, async () => ({ google: provider !== null }))

  defineRoute(app, ROUTES.authSignup, async (request, reply) => {
    const email = normalizeEmail(request.body.email)
    // O hash roda antes de olhar o banco: e-mail novo e e-mail repetido custam o mesmo (AUTH-02).
    const passwordHash = await hashPassword(request.body.password)
    const now = clock()
    let user: SessionUser
    try {
      const { rows } = await db.query<{ id: string }>(
        'INSERT INTO users (email, password_hash, created_at) VALUES ($1, $2, $3) RETURNING id',
        [email, passwordHash, now.toISOString()],
      )
      user = { id: (rows[0] as { id: string }).id, email }
    } catch (error) {
      if (isUniqueViolation(error)) throw new AppError(422, 'signup_failed', 'could not create the account')
      throw error
    }
    reply.code(201)
    return createSession(db, user, now)
  })

  defineRoute(app, ROUTES.authLogin, async (request) => {
    const email = normalizeEmail(request.body.email)
    const key = throttleKey(email, request.ip)
    const now = clock()

    const gate = loginGate(await readThrottle(db, key), now.getTime())
    if (!gate.allowed) {
      throw new AppError(429, 'too_many_attempts', 'too many failed sign-in attempts', {
        retryAfterSec: gate.retryAfterSec,
      })
    }

    const { rows } = await db.query<{ id: string; email: string; password_hash: string | null }>(
      'SELECT id, email, password_hash FROM users WHERE email = $1',
      [email],
    )
    const user = rows[0]
    // Conta que não existe e senha errada seguem o mesmo caminho e respondem igual (AUTH-03).
    const matches = await verifyPassword(user?.password_hash ?? null, request.body.password)
    if (!user || !matches) {
      await recordFailure(db, key, now)
      throw new AppError(401, 'invalid_credentials', 'wrong e-mail or password')
    }
    await clearThrottle(db, key)
    return createSession(db, { id: user.id, email: user.email }, now)
  })

  defineRoute(app, ROUTES.authLogout, async (request, reply) => {
    const token = bearerToken(request)
    if (request.user && token) await endSession(db, request.user.id, token)
    return noContent(reply)
  })

  await googleRoutes(app, provider)
}
