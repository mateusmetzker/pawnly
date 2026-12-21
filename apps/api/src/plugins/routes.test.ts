import { ErrorBodySchema, type RouteDef } from '@pawnly/core'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { z } from 'zod'
import type { Db } from '../db'
import { migratedDb, startTestApp } from '../test/harness'
import { AppError } from './errors'
import { defineRoute, notImplemented } from './routes'

// Rotas só deste teste, no formato do contrato, para provar o que `defineRoute`,
// `notImplemented` e o handler de erro fazem com qualquer rota de /v1.
const Echo = {
  method: 'PUT',
  url: '/v1/_teste/eco/:id',
  module: 'health',
  summary: 'Devolve o que recebeu',
  auth: false,
  rate: 'none',
  params: z.strictObject({ id: z.string().regex(/^[a-z]+$/) }),
  query: z.strictObject({ vezes: z.coerce.number().int().min(1).max(3).default(1) }),
  body: z.strictObject({ texto: z.string().min(1).max(10) }),
  response: { 200: z.strictObject({ id: z.string(), eco: z.string() }) },
} as const satisfies RouteDef

const Falhas = {
  method: 'GET',
  url: '/v1/_teste/falha/:tipo',
  module: 'health',
  summary: 'Falha do jeito pedido',
  auth: false,
  rate: 'none',
  params: z.strictObject({ tipo: z.string() }),
  response: { 200: z.strictObject({ ok: z.literal(true) }) },
} as const satisfies RouteDef

const Protegida = {
  method: 'GET',
  url: '/v1/_teste/protegida',
  module: 'account',
  summary: 'Só com sessão',
  auth: true,
  rate: 'none',
  response: { 200: z.strictObject({ id: z.string() }) },
} as const satisfies RouteDef

const Futura = {
  method: 'POST',
  url: '/v1/_teste/futura',
  module: 'sync',
  summary: 'Ainda sem implementação',
  auth: true,
  rate: 'account',
  body: z.strictObject({ obrigatorio: z.string() }),
  response: { 200: z.strictObject({ ok: z.literal(true) }) },
} as const satisfies RouteDef

describe('rotas montadas do contrato', () => {
  let db: Db
  let app: FastifyInstance
  let handlerRuns = 0

  beforeAll(async () => {
    db = await migratedDb()
    app = await startTestApp({
      db,
      setup(instance) {
        defineRoute(instance, Echo, async (request) => ({
          id: request.params.id,
          eco: request.body.texto.repeat(request.query.vezes),
        }))
        defineRoute(instance, Falhas, async (request) => {
          if (request.params.tipo === 'dominio') {
            throw new AppError(422, 'signup_failed', 'could not sign up', { campo: 'email' })
          }
          if (request.params.tipo === 'inesperada') throw new Error('senha do banco: hunter2')
          // Resposta fora do schema do contrato.
          return { ok: false } as unknown as { ok: true }
        })
        defineRoute(instance, Protegida, async (request) => {
          handlerRuns++
          return { id: request.user?.id ?? '' }
        })
        notImplemented(instance, Futura)
      },
    })
  })

  afterAll(async () => {
    await app.close()
    await db.close()
  })

  it('API-01 a rota recebe params, query e body já validados e convertidos pelo schema do contrato', async () => {
    const response = await app.inject({ method: 'PUT', url: '/v1/_teste/eco/abc?vezes=2', payload: { texto: 'xy' } })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 'abc', eco: 'xyxy' })
  })

  it('API-01 a query usa o valor padrão do contrato quando não vem', async () => {
    const response = await app.inject({ method: 'PUT', url: '/v1/_teste/eco/abc', payload: { texto: 'xy' } })

    expect(response.json()).toEqual({ id: 'abc', eco: 'xy' })
  })

  it.each([
    ['param fora do formato', '/v1/_teste/eco/ABC', { texto: 'xy' }, '/id'],
    ['query fora do limite', '/v1/_teste/eco/abc?vezes=9', { texto: 'xy' }, '/vezes'],
    ['body sem o campo', '/v1/_teste/eco/abc', {}, '/texto'],
    ['body com campo a mais', '/v1/_teste/eco/abc', { texto: 'xy', extra: 1 }, '/'],
    ['body com texto longo demais', '/v1/_teste/eco/abc', { texto: 'x'.repeat(11) }, '/texto'],
  ])('API-01 %s responde 400 validation_error e diz o campo', async (_caso, url, payload, path) => {
    const response = await app.inject({ method: 'PUT', url, payload })

    expect(response.statusCode).toBe(400)
    const body = ErrorBodySchema.parse(response.json())
    expect(body.error.code).toBe('validation_error')
    const issues = body.error.details?.issues as { path: string; message: string }[]
    expect(issues.map((issue) => issue.path)).toContain(path)
  })

  it('API-01 AppError sai com o status, o código e os detalhes dados', async () => {
    const response = await app.inject({ method: 'GET', url: '/v1/_teste/falha/dominio' })

    expect(response.statusCode).toBe(422)
    expect(response.json()).toEqual({
      error: { code: 'signup_failed', message: 'could not sign up', details: { campo: 'email' } },
    })
  })

  it('API-01 erro inesperado vira 500 internal sem vazar a mensagem', async () => {
    const response = await app.inject({ method: 'GET', url: '/v1/_teste/falha/inesperada' })

    expect(response.statusCode).toBe(500)
    expect(response.json()).toEqual({ error: { code: 'internal', message: 'internal error' } })
    expect(response.body).not.toContain('hunter2')
  })

  it('API-01 resposta fora do schema do contrato não sai: vira 500 internal', async () => {
    const response = await app.inject({ method: 'GET', url: '/v1/_teste/falha/schema' })

    expect(response.statusCode).toBe(500)
    expect(ErrorBodySchema.parse(response.json()).error.code).toBe('internal')
  })

  it('API-01 rota marcada com auth no contrato recusa pedido sem token com 401 invalid_token, antes do handler', async () => {
    const semToken = await app.inject({ method: 'GET', url: '/v1/_teste/protegida' })
    const tokenInvalido = await app.inject({
      method: 'GET',
      url: '/v1/_teste/protegida',
      headers: { authorization: 'Bearer nao-e-um-token-de-sessao' },
    })

    for (const response of [semToken, tokenInvalido]) {
      expect(response.statusCode).toBe(401)
      expect(ErrorBodySchema.parse(response.json()).error.code).toBe('invalid_token')
    }
    expect(handlerRuns).toBe(0)
  })

  it('API-01 notImplemented responde 501 not_implemented sem exigir token nem validar o pedido', async () => {
    const response = await app.inject({ method: 'POST', url: '/v1/_teste/futura', payload: { errado: true } })

    expect(response.statusCode).toBe(501)
    const body = ErrorBodySchema.parse(response.json())
    expect(body.error.code).toBe('not_implemented')
    expect(body.error.message).toContain('POST /v1/_teste/futura')
  })
})
