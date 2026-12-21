import type { FastifyReply } from 'fastify'

/**
 * Responde 204, sem corpo. O `reply` tipado pelo contrato só conhece os status
 * que têm schema; o 204 das rotas com `empty: 204` fica fora dele.
 */
export function noContent(reply: unknown): FastifyReply {
  return (reply as FastifyReply).code(204).send()
}
