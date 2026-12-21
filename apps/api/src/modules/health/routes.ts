import { ROUTES } from '@pawnly/core'
import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { AppError } from '../../plugins/errors'
import { routeOptions } from '../../plugins/routes'

/** Saúde: a api está de pé e o banco responde. O healthcheck do Docker e o `live-up.sh --check` batem aqui. */
export default async function healthRoutes(app: FastifyInstance): Promise<void> {
  const { db, config } = app.deps

  app.withTypeProvider<ZodTypeProvider>().route({
    ...routeOptions(app, ROUTES.health),
    // O healthcheck do Docker bate aqui a cada poucos segundos: fora do log de pedidos.
    logLevel: 'warn',
    handler: async (request) => {
      try {
        await db.query('SELECT 1')
      } catch (error) {
        request.log.error({ err: error }, 'health: database is not answering')
        throw new AppError(503, 'unavailable', 'database is not answering')
      }
      return { status: 'ok' as const, db: 'ok' as const, version: config.version }
    },
  })
}
