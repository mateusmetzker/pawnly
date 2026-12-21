import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import fp from 'fastify-plugin'
import { AppError } from './errors'

declare module 'fastify' {
  interface FastifyInstance {
    /**
     * preHandler das rotas protegidas: lê o Bearer, acha a sessão e põe
     * `request.user`. `routeOptions` liga sozinho em toda rota com `auth: true`.
     */
    requireUser: (request: FastifyRequest, reply: FastifyReply) => Promise<void>
  }
  interface FastifyRequest {
    /** A conta da sessão. O id da conta vem só daqui (N3). */
    user: { id: string } | null
  }
}

/**
 * Guarda de sessão.
 *
 * STUB do S1: nenhuma sessão existe ainda, então todo pedido é recusado com
 * 401 `invalid_token`. O S6 é dono deste arquivo e entrega a guarda real
 * (SHA-256 do token, sessão não expirada em `app.deps.db`, `app.deps.clock`),
 * mantendo os nomes `requireUser` e `request.user`.
 */
export default fp(
  async function authGuard(app: FastifyInstance) {
    app.decorateRequest('user', null)
    app.decorate('requireUser', async () => {
      throw new AppError(401, 'invalid_token', 'missing, invalid or expired token')
    })
  },
  { name: 'pawnly-auth-guard' },
)
