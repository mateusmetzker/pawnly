import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import fp from 'fastify-plugin'
import { bearerToken, findSessionUser } from '../modules/auth/sessions'
import { AppError } from './errors'

declare module 'fastify' {
  interface FastifyInstance {
    /**
     * Hook `onRequest` das rotas protegidas: lê o Bearer, acha a sessão e põe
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
 * Guarda de sessão (API-03): lê `Authorization: Bearer`, calcula o SHA-256 do
 * token e procura uma sessão que ainda não venceu, pelo relógio injetado.
 * Token ausente, malformado, desconhecido ou vencido responde igual: 401
 * `invalid_token`, sem dizer qual foi o caso.
 */
export default fp(
  async function authGuard(app: FastifyInstance) {
    app.decorateRequest('user', null)
    app.decorate('requireUser', async (request: FastifyRequest) => {
      const token = bearerToken(request)
      const user = token === null ? null : await findSessionUser(app.deps.db, token, app.deps.clock())
      if (user === null) throw new AppError(401, 'invalid_token', 'missing, invalid or expired token')
      request.user = user
    })
  },
  { name: 'pawnly-auth-guard' },
)
