import { ROUTES, type RouteDef } from '@pawnly/core'
import type { FastifyInstance } from 'fastify'
import { notImplemented } from '../../plugins/routes'

/**
 * A conta da sessão: dados, senha e exclusão (AUTH-05, AUTH-06).
 *
 * STUB do S1: toda rota do módulo responde 501 `not_implemented`. O S6 é
 * dono desta pasta e troca cada `notImplemented` por `defineRoute`, sem
 * escrever schema: ele já está em `ROUTES`.
 */
export default async function accountRoutes(app: FastifyInstance): Promise<void> {
  for (const def of Object.values(ROUTES) as RouteDef[]) {
    if (def.module === 'account') notImplemented(app, def)
  }
}
