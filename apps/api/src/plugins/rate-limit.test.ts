import { ErrorBodySchema, type RouteDef } from '@pawnly/core'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { z } from 'zod'
import type { Db } from '../db'
import { migratedDb, startTestApp } from '../test/harness'
import { defineRoute } from './routes'

const PorConta = {
  method: 'GET',
  url: '/v1/_teste/por-conta',
  module: 'account',
  summary: 'Balde por conta',
  auth: false,
  rate: 'account',
  response: { 200: z.strictObject({ ok: z.literal(true) }) },
} as const satisfies RouteDef

const DeAuth = {
  method: 'GET',
  url: '/v1/_teste/de-auth',
  module: 'auth',
  summary: 'Balde de auth',
  auth: false,
  rate: 'auth',
  response: { 200: z.strictObject({ ok: z.literal(true) }) },
} as const satisfies RouteDef

// 127.0.0.1 é o proxy da própria rede (o nginx); o IP de quem chegou vem no X-Forwarded-For.
function viaProxy(ip: string) {
  return { 'x-forwarded-for': ip }
}

describe('limite de taxa', () => {
  let db: Db
  let app: FastifyInstance

  beforeAll(async () => {
    db = await migratedDb()
  })

  afterAll(async () => {
    await db.close()
  })

  // Uma api nova a cada teste: a contagem é em memória e começa do zero.
  beforeEach(async () => {
    await app?.close()
    app = await startTestApp({
      db,
      config: { rateLimit: { public: 3, auth: 2, account: 2 } },
      setup(instance) {
        defineRoute(instance, PorConta, async () => ({ ok: true as const }))
        defineRoute(instance, DeAuth, async () => ({ ok: true as const }))
      },
    })
  })

  afterAll(async () => {
    await app?.close()
  })

  async function get(url: string, headers: Record<string, string> = {}, remoteAddress?: string) {
    return app.inject(remoteAddress ? { method: 'GET', url, headers, remoteAddress } : { method: 'GET', url, headers })
  }

  it('API-01 passou do limite do balde em um minuto: 429 rate_limited, com retry-after', async () => {
    const ip = viaProxy('203.0.113.10')
    for (let i = 0; i < 3; i++) expect((await get('/v1/content/trail', ip)).statusCode).toBe(200)

    const blocked = await get('/v1/content/trail', ip)

    expect(blocked.statusCode).toBe(429)
    const body = ErrorBodySchema.parse(blocked.json())
    expect(body.error.code).toBe('rate_limited')
    const retryAfterSec = body.error.details?.retryAfterSec as number
    expect(retryAfterSec).toBeGreaterThan(0)
    expect(retryAfterSec).toBeLessThanOrEqual(60)
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0)
  })

  it('API-01 as rotas públicas de conteúdo dividem o mesmo limite', async () => {
    const ip = viaProxy('203.0.113.11')
    expect((await get('/v1/content/trail', ip)).statusCode).toBe(200)
    expect((await get('/v1/content/openings', ip)).statusCode).toBe(200)
    expect((await get('/v1/content/lessons/torre-anda', ip)).statusCode).toBe(200)

    expect((await get('/v1/content/openings/italiana', ip)).statusCode).toBe(429)
  })

  it('API-01 cada IP tem a sua contagem, e cada balde tem a sua', async () => {
    const one = viaProxy('203.0.113.12')
    for (let i = 0; i < 3; i++) await get('/v1/content/trail', one)
    expect((await get('/v1/content/trail', one)).statusCode).toBe(429)

    // Outro IP não é afetado.
    expect((await get('/v1/content/trail', viaProxy('203.0.113.13'))).statusCode).toBe(200)
    // O balde de auth do mesmo IP também não: tem o limite dele (2).
    expect((await get('/v1/_teste/de-auth', one)).statusCode).toBe(200)
    expect((await get('/v1/_teste/de-auth', one)).statusCode).toBe(200)
    expect((await get('/v1/_teste/de-auth', one)).statusCode).toBe(429)
  })

  it('API-01 quem fala direto com a api, sem o proxy, não escolhe o próprio IP pelo cabeçalho', async () => {
    const peer = '203.0.113.50'
    const statuses: number[] = []
    for (let i = 0; i < 4; i++) {
      statuses.push((await get('/v1/content/trail', viaProxy(`198.51.100.${i + 1}`), peer)).statusCode)
    }

    expect(statuses).toEqual([200, 200, 200, 429])
  })

  it('API-01 a saúde não tem limite', async () => {
    const ip = viaProxy('203.0.113.14')
    for (let i = 0; i < 10; i++) expect((await get('/v1/health', ip)).statusCode).toBe(200)
  })

  it('API-01 o balde das rotas de conta conta por sessão, não por IP', async () => {
    const ip = viaProxy('203.0.113.15')
    const ana = { ...ip, authorization: 'Bearer token-da-ana' }
    const bia = { ...ip, authorization: 'Bearer token-da-bia' }

    expect((await get('/v1/_teste/por-conta', ana)).statusCode).toBe(200)
    expect((await get('/v1/_teste/por-conta', ana)).statusCode).toBe(200)
    expect((await get('/v1/_teste/por-conta', ana)).statusCode).toBe(429)

    // Mesmo IP, outra sessão: contagem própria.
    expect((await get('/v1/_teste/por-conta', bia)).statusCode).toBe(200)
  })
})
