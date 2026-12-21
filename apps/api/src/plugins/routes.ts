import { ROUTES, type RouteDef } from '@pawnly/core'
import type {
  ContextConfigDefault,
  FastifyInstance,
  FastifyReply,
  FastifyRequest,
  RawReplyDefaultExpression,
  RawRequestDefaultExpression,
  RawServerDefault,
  RouteGenericInterface,
  RouteHandlerMethod,
} from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { AppError } from './errors'

/**
 * Registro de rotas a partir do contrato. Nenhum módulo escreve schema
 * próprio: tudo sai de `ROUTES` (packages/core). Assim o OpenAPI commitado não
 * muda quando um slice troca o 501 pela implementação.
 *
 *   defineRoute(app, ROUTES.contentLesson, async (request) => {
 *     const lesson = content.lessons[request.params.id]   // já validado e tipado
 *     if (!lesson) throw new AppError(404, 'not_found', 'lesson not found')
 *     return lesson
 *   })
 */

type Prop<R, K extends PropertyKey> = R extends Record<K, infer V> ? V : undefined

/** O schema do Fastify de uma rota do contrato, com os tipos zod preservados. */
export interface RouteSchema<R extends RouteDef> {
  operationId: string
  summary: string
  tags: string[]
  security?: Record<string, string[]>[]
  params: Prop<R, 'params'>
  querystring: Prop<R, 'query'>
  body: Prop<R, 'body'>
  response: R['response']
}

export interface RouteOptionsOf<R extends RouteDef> {
  method: R['method']
  url: R['url']
  schema: RouteSchema<R>
  onRequest?: ((request: FastifyRequest, reply: FastifyReply) => Promise<unknown>)[]
}

export type RouteHandler<R extends RouteDef> = RouteHandlerMethod<
  RawServerDefault,
  RawRequestDefaultExpression,
  RawReplyDefaultExpression,
  RouteGenericInterface,
  ContextConfigDefault,
  RouteSchema<R>,
  ZodTypeProvider
>

const NAMES = new Map<RouteDef, string>(Object.entries(ROUTES).map(([name, def]) => [def, name]))

/** O nome da rota em `ROUTES`; vira o `operationId` do OpenAPI. */
export function routeName(def: RouteDef): string {
  return NAMES.get(def) ?? `${def.method.toLowerCase()}${def.url.replace(/[^A-Za-z0-9]+/g, '_')}`
}

/** O schema da rota: o mesmo para a implementação e para o stub 501. */
export function routeSchema<const R extends RouteDef>(def: R): RouteSchema<R> {
  const schema: Record<string, unknown> = {
    operationId: routeName(def),
    summary: def.summary,
    tags: [def.module],
    response: def.response,
  }
  if (def.auth) schema.security = [{ bearerAuth: [] }]
  if (def.params) schema.params = def.params
  if (def.query) schema.querystring = def.query
  if (def.body) schema.body = def.body
  return schema as unknown as RouteSchema<R>
}

/**
 * As opções da rota no Fastify, montadas do contrato: método, caminho,
 * schema, o limitador do balde e, quando `def.auth`, a guarda de sessão
 * (`app.requireUser`). Junte o `handler` e registre com
 * `app.withTypeProvider<ZodTypeProvider>().route(...)`, ou use `defineRoute`.
 */
export function routeOptions<const R extends RouteDef>(app: FastifyInstance, def: R): RouteOptionsOf<R> {
  const options: RouteOptionsOf<R> = { method: def.method, url: def.url, schema: routeSchema(def) }
  const limiter = app.rateLimiters[def.rate]
  // A sessão é conferida antes de o corpo ser lido e validado: sem ela a resposta é 401, nunca 400 (API-03).
  const onRequest = [...(limiter ? [limiter] : []), ...(def.auth ? [app.requireUser] : [])]
  if (onRequest.length > 0) options.onRequest = onRequest
  return options
}

/** Registra a rota do contrato com o seu handler. `request.params`, `query` e `body` chegam validados e tipados. */
export function defineRoute<const R extends RouteDef>(app: FastifyInstance, def: R, handler: RouteHandler<R>): void {
  app.withTypeProvider<ZodTypeProvider>().route({ ...routeOptions(app, def), handler })
}

/**
 * Registra a rota do contrato respondendo 501 `not_implemented`: o slice dono
 * do módulo ainda não entrou. Sem guarda e sem validar o pedido; o schema fica
 * só para o OpenAPI.
 */
export function notImplemented(app: FastifyInstance, def: RouteDef): void {
  const refuse = async (): Promise<never> => {
    throw new AppError(501, 'not_implemented', `${def.method} ${def.url} is not implemented yet`)
  }
  app.route({ method: def.method, url: def.url, schema: routeSchema(def), preValidation: refuse, handler: refuse })
}
