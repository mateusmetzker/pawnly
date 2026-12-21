import { ROUTES, type RouteDef } from '@pawnly/core'
import type { FastifyInstance } from 'fastify'
import { notImplemented } from '../../plugins/routes'

/**
 * Próximo lote de quebra-cabeças (PUZ-05).
 *
 * STUB do S1: toda rota do módulo responde 501 `not_implemented`. O S3 é
 * dono desta pasta e troca cada `notImplemented` por `defineRoute`, sem
 * escrever schema: ele já está em `ROUTES`.
 */
export default async function puzzlesRoutes(app: FastifyInstance): Promise<void> {
  for (const def of Object.values(ROUTES) as RouteDef[]) {
    if (def.module === 'puzzles') notImplemented(app, def)
  }
}
