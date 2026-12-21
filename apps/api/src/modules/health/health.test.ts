import { ErrorBodySchema, HealthResponseSchema } from '@pawnly/core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Db } from '../../db'
import { migratedDb, startTestApp } from '../../test/harness'

describe('GET /v1/health', () => {
  let db: Db

  beforeAll(async () => {
    db = await migratedDb()
  })

  afterAll(async () => {
    await db.close()
  })

  it('API-01 com a api de pé e o banco respondendo: 200 com status, db e a versão', async () => {
    const app = await startTestApp({ db, config: { version: '9.8.7' } })

    const response = await app.inject({ method: 'GET', url: '/v1/health' })

    expect(response.statusCode).toBe(200)
    expect(HealthResponseSchema.parse(response.json())).toEqual({ status: 'ok', db: 'ok', version: '9.8.7' })
    await app.close()
  })

  it('API-01 com o banco fora do ar: 503 unavailable, sem vazar o erro do banco', async () => {
    const down: Db = {
      ...db,
      query: async () => {
        throw new Error('connect ECONNREFUSED 10.0.0.5:5432 user=pawnly')
      },
    }
    const app = await startTestApp({ db: down })

    const response = await app.inject({ method: 'GET', url: '/v1/health' })

    expect(response.statusCode).toBe(503)
    expect(ErrorBodySchema.parse(response.json()).error.code).toBe('unavailable')
    expect(response.body).not.toContain('ECONNREFUSED')
    expect(response.body).not.toContain('10.0.0.5')
    await app.close()
  })
})
