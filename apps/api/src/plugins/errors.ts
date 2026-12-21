import type { ErrorBody, ErrorCode } from '@pawnly/core'
import type { FastifyError, FastifyInstance } from 'fastify'
import fp from 'fastify-plugin'
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod'

/**
 * Erro de domínio com o código do contrato. É o único jeito de um módulo
 * responder erro: `throw new AppError(404, 'not_found', 'lesson not found')`.
 * `message` é para quem desenvolve, em inglês; a tela traduz pelo `code`.
 */
export class AppError extends Error {
  readonly status: number
  readonly code: ErrorCode
  readonly details?: Record<string, unknown>

  constructor(status: number, code: ErrorCode, message: string, details?: Record<string, unknown>) {
    super(message)
    this.name = 'AppError'
    this.status = status
    this.code = code
    if (details !== undefined) this.details = details
  }
}

export function errorBody(code: ErrorCode, message: string, details?: Record<string, unknown>): ErrorBody {
  return { error: details === undefined ? { code, message } : { code, message, details } }
}

/**
 * O handler único de erro: todo erro sai como `{ error: { code, message, details? } }`.
 * Schema inválido vira 400, `AppError` leva o seu código, rota que não existe
 * vira 404 e o resto vira 500 `internal`, sem detalhe.
 */
export default fp(
  async function errors(app: FastifyInstance) {
    app.setNotFoundHandler((_request, reply) => {
      reply.code(404).send(errorBody('not_found', 'route not found'))
    })

    app.setErrorHandler((error: FastifyError | AppError, request, reply) => {
      if (error instanceof AppError) {
        reply.code(error.status).send(errorBody(error.code, error.message, error.details))
        return
      }
      if (hasZodFastifySchemaValidationErrors(error)) {
        const issues = error.validation.map((issue) => ({ path: issue.instancePath, message: issue.message }))
        reply.code(400).send(errorBody('validation_error', 'request does not match the schema', { issues }))
        return
      }
      const status = typeof error.statusCode === 'number' ? error.statusCode : 500
      if (status === 404) {
        reply.code(404).send(errorBody('not_found', 'not found'))
        return
      }
      if (status === 429) {
        reply.code(429).send(errorBody('rate_limited', 'too many requests'))
        return
      }
      // Corpo que não é JSON, grande demais ou com tipo de conteúdo errado: o pedido é que está errado.
      if (status >= 400 && status < 500) {
        reply.code(400).send(errorBody('validation_error', error.message))
        return
      }
      request.log.error({ err: error }, 'unhandled error')
      reply.code(500).send(errorBody('internal', 'internal error'))
    })
  },
  { name: 'pawnly-errors' },
)
