import { ROUTES, type RouteDef } from '@pawnly/core'
import type { FastifyInstance } from 'fastify'
import { notImplemented } from '../../plugins/routes'

/**
 * Contas: cadastro, login, Google e logout (AUTH-01..07).
 *
 * STUB do S1: toda rota do módulo responde 501 `not_implemented`. O S6 é
 * dono desta pasta e troca cada `notImplemented` por `defineRoute`, sem
 * escrever schema: ele já está em `ROUTES`.
 */
export default async function authRoutes(app: FastifyInstance): Promise<void> {
  for (const def of Object.values(ROUTES) as RouteDef[]) {
    if (def.module === 'auth') notImplemented(app, def)
  }
}
