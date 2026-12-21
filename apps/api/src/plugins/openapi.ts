import swagger from '@fastify/swagger'
import { ROUTES, type RouteDef } from '@pawnly/core'
import type { FastifyInstance } from 'fastify'
import fp from 'fastify-plugin'
import { jsonSchemaTransform, jsonSchemaTransformObject } from 'fastify-type-provider-zod'

/** Versão do contrato /v1. Não é a versão do build: o documento não pode mudar a cada deploy. */
export const API_CONTRACT_VERSION = '1.0.0'

const DESCRIPTION = [
  'API do Pawnly, usada pela web, pelo PWA e pelo app Flutter.',
  '',
  'Corpo sempre JSON. Todo erro tem o corpo `ErrorBody`: `{ "error": { "code", "message", "details"? } }`.',
  '`message` é texto para quem desenvolve; a tela traduz pelo `code`.',
  '',
  'Códigos gerais, em qualquer rota: 400 `validation_error`, 401 `invalid_token`, 404 `not_found`,',
  '429 `rate_limited`, 500 `internal` e 501 `not_implemented`.',
  '',
  'Gerado de `packages/core/src/contract/routes.ts` por `npm run openapi`. Não edite à mão.',
].join('\n')

const EMPTY_DESCRIPTION: Record<number, string> = { 204: 'Sem corpo', 302: 'Redirecionamento' }

const BY_ROUTE = new Map<string, RouteDef>(
  Object.values(ROUTES).map((def: RouteDef) => [`${def.method} ${def.url}`, def]),
)

/** OpenAPI 3.1 a partir dos schemas zod do contrato (API-02). */
export default fp(
  async function openapi(app: FastifyInstance) {
    await app.register(swagger, {
      openapi: {
        openapi: '3.1.0',
        info: {
          title: 'Pawnly API',
          version: API_CONTRACT_VERSION,
          description: DESCRIPTION,
          license: { name: 'MIT', identifier: 'MIT' },
        },
        servers: [{ url: '/', description: 'A mesma origem da web' }],
        components: {
          securitySchemes: {
            bearerAuth: {
              type: 'http',
              scheme: 'bearer',
              description: 'Token opaco de sessão, devolvido por signup, login e google/finish. Vale 30 dias.',
            },
          },
        },
      },
      transform(document) {
        const transformed = jsonSchemaTransform(document)
        const methods = [document.route.method].flat()
        const def = BY_ROUTE.get(`${methods[0]} ${document.url}`)
        // Sucesso sem corpo (204, 302) não tem schema zod; entra aqui para aparecer no documento.
        if (def?.empty && transformed.schema) {
          const schema = transformed.schema as { response?: Record<string, unknown> }
          schema.response = {
            ...schema.response,
            [def.empty]: { type: 'null', description: EMPTY_DESCRIPTION[def.empty] },
          }
        }
        return transformed
      },
      transformObject: jsonSchemaTransformObject,
    })
  },
  { name: 'pawnly-openapi' },
)

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys)
  if (value === null || typeof value !== 'object') return value
  const source = value as Record<string, unknown>
  const sorted: Record<string, unknown> = {}
  for (const key of Object.keys(source).sort()) sorted[key] = sortKeys(source[key])
  return sorted
}

/**
 * O documento OpenAPI em texto, do jeito que vai para `openapi/pawnly-v1.json`.
 * As chaves saem em ordem alfabética: a mesma entrada dá os mesmos bytes, e a
 * ordem em que os módulos registram as rotas não muda o arquivo.
 */
export async function renderOpenApi(app: FastifyInstance): Promise<string> {
  await app.ready()
  return `${JSON.stringify(sortKeys(app.swagger()), null, 2)}\n`
}
