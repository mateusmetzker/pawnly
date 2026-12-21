import { createHash } from 'node:crypto'
import rateLimit from '@fastify/rate-limit'
import type { RateBucket } from '@pawnly/core'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import fp from 'fastify-plugin'
import { AppError } from './errors'

export type RateLimitHook = (request: FastifyRequest, reply: FastifyReply) => Promise<unknown>

declare module 'fastify' {
  interface FastifyInstance {
    /** O limitador de cada balde do contrato (`RouteDef.rate`). `routeOptions` liga sozinho. */
    rateLimiters: Record<RateBucket, RateLimitHook | null>
  }
}

const WINDOW_MS = 60_000

function byIp(request: FastifyRequest): string {
  return request.ip
}

/** Por conta: o hash do cabeçalho de sessão, para o token não ficar na memória do limitador. Sem cabeçalho, o IP. */
function byAccount(request: FastifyRequest): string {
  const header = request.headers.authorization
  return header ? `t:${createHash('sha256').update(header).digest('base64url')}` : request.ip
}

/**
 * Limite de taxa em memória (uma instância na v1), por balde: as rotas do
 * mesmo balde dividem a contagem. `public` e `auth` contam por IP; `account`
 * conta por conta. Os números por minuto vêm de `config.rateLimit`, e o e2e
 * os sobe por env. Passou do limite: 429 `rate_limited`, com `retry-after`.
 */
export default fp(
  async function rateLimits(app: FastifyInstance) {
    const limits = app.deps.config.rateLimit
    await app.register(rateLimit, {
      global: false,
      errorResponseBuilder: (_request, context) =>
        new AppError(429, 'rate_limited', 'too many requests', { retryAfterSec: Math.ceil(context.ttl / 1000) }),
    })
    app.decorate('rateLimiters', {
      none: null,
      public: app.rateLimit({ max: limits.public, timeWindow: WINDOW_MS, keyGenerator: byIp }),
      auth: app.rateLimit({ max: limits.auth, timeWindow: WINDOW_MS, keyGenerator: byIp }),
      account: app.rateLimit({ max: limits.account, timeWindow: WINDOW_MS, keyGenerator: byAccount }),
    })
  },
  { name: 'pawnly-rate-limit' },
)
