import { createHash, randomUUID } from 'node:crypto'
import type { Session } from '@pawnly/core'
import type { FastifyInstance } from 'fastify'
import type { Config } from '../../config'
import type { OidcClaims, OidcProvider } from './oidc'

/**
 * Apoio dos testes de contas, sync e partida (não é teste): contas novas,
 * relógio que o teste anda, eventos no formato do contrato e um provedor OIDC
 * de mentira.
 */

/** Limite de taxa fora do caminho: os testes de um arquivo saem todos do mesmo IP. */
export const OPEN_LIMITS: Partial<Config> = {
  rateLimit: { public: 1_000_000, auth: 1_000_000, account: 1_000_000 },
}

export const PASSWORD = 'tabuleiro-2026'

export function newEmail(): string {
  return `t-${randomUUID()}@pawnly.test`
}

export function bearer(token: string): { authorization: string } {
  return { authorization: `Bearer ${token}` }
}

export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR

export interface TestClock {
  now: () => Date
  advance(ms: number): void
  set(iso: string): void
}

/** Um relógio que só anda quando o teste manda. */
export function testClock(start = '2026-12-20T15:00:00.000Z'): TestClock {
  let current = Date.parse(start)
  return {
    now: () => new Date(current),
    advance(ms) {
      current += ms
    },
    set(iso) {
      current = Date.parse(iso)
    },
  }
}

export interface TestAccount extends Session {
  email: string
  password: string
}

/** Cria uma conta pela rota de cadastro, como a tela faz. */
export async function signup(
  app: FastifyInstance,
  data: { email?: string; password?: string } = {},
): Promise<TestAccount> {
  const email = data.email ?? newEmail()
  const password = data.password ?? PASSWORD
  const response = await app.inject({
    method: 'POST',
    url: '/v1/auth/signup',
    payload: { email, password, age13: true },
  })
  if (response.statusCode !== 201) throw new Error(`signup respondeu ${response.statusCode}: ${response.body}`)
  return { ...(response.json() as Session), email, password }
}

export function login(app: FastifyInstance, email: string, password: string, ip?: string) {
  return app.inject({
    method: 'POST',
    url: '/v1/auth/login',
    payload: { email, password },
    ...(ip ? { remoteAddress: ip } : {}),
  })
}

export interface TestEvent {
  id: string
  kind: string
  payload: Record<string, unknown>
  occurredAt: string
  localDate: string
  tz: string
}

/** Um evento no formato do contrato. O dia local é o do instante em UTC, a não ser que o teste diga outro. */
export function event(
  kind: string,
  payload: Record<string, unknown>,
  at = '2026-12-20T15:00:00.000Z',
  localDate = at.slice(0, 10),
): TestEvent {
  return { id: randomUUID(), kind, payload, occurredAt: at, localDate, tz: 'America/Sao_Paulo' }
}

export function lessonCompleted(lessonId: string, at?: string, localDate?: string): TestEvent {
  return event('lesson.completed', { lessonId }, at, localDate)
}

export function sync(app: FastifyInstance, token: string, events: unknown[], tz = 'America/Sao_Paulo') {
  return app.inject({ method: 'POST', url: '/v1/sync', headers: bearer(token), payload: { tz, events } })
}

export interface FakeOidc {
  provider: OidcProvider
  /** O que a pessoa faz no provedor: entra com estas claims e volta com um código. */
  signIn(claims: OidcClaims): string
  /** Faz a próxima troca de código falhar, como um provedor fora do ar. */
  failNextExchange(): void
}

/**
 * Provedor OIDC de mentira. Confere o que um provedor de verdade conferiria:
 * o `state` e o `nonce` são os da tentativa, o `code_verifier` bate com o
 * `code_challenge` (PKCE S256) e cada código vale uma vez.
 */
export function fakeOidc(): FakeOidc {
  const attempts = new Map<string, { nonce: string; codeChallenge: string; redirectUri: string }>()
  const codes = new Map<string, OidcClaims>()
  let failing = false
  return {
    provider: {
      async authorizationUrl({ redirectUri, state, nonce, codeChallenge }) {
        attempts.set(state, { nonce, codeChallenge, redirectUri })
        const query = new URLSearchParams({
          response_type: 'code',
          redirect_uri: redirectUri,
          state,
          nonce,
          code_challenge: codeChallenge,
          code_challenge_method: 'S256',
        })
        return `https://idp.pawnly.test/authorize?${query.toString()}`
      },
      async exchange({ callbackUrl, state, nonce, codeVerifier }) {
        if (failing) {
          failing = false
          throw new Error('idp: unavailable')
        }
        const url = new URL(callbackUrl)
        const attempt = attempts.get(state)
        if (!attempt) throw new Error('idp: unknown state')
        if (`${url.origin}${url.pathname}` !== attempt.redirectUri) throw new Error('idp: redirect_uri mismatch')
        if (attempt.nonce !== nonce) throw new Error('idp: nonce mismatch')
        if (createHash('sha256').update(codeVerifier).digest('base64url') !== attempt.codeChallenge) {
          throw new Error('idp: PKCE verifier does not match the challenge')
        }
        const code = url.searchParams.get('code') ?? ''
        const claims = codes.get(code)
        if (!claims) throw new Error('idp: invalid code')
        codes.delete(code)
        return claims
      },
    },
    signIn(claims) {
      const code = `code-${randomUUID()}`
      codes.set(code, claims)
      return code
    },
    failNextExchange() {
      failing = true
    },
  }
}
