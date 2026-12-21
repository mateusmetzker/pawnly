import { ERROR_CODES, ErrorBodySchema, ROUTES, type RouteDef, routePath } from '@pawnly/core'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Db } from './db'
import { bearer, signup } from './modules/auth/test-support'
import { migratedDb, startTestApp } from './test/harness'

const routes = Object.entries(ROUTES) as [string, RouteDef][]

/** O pedido mais simples que chega à rota: sem token e, onde há corpo, um objeto vazio. */
function requestFor(def: RouteDef) {
  const url = routePath(def.url, { id: 'qualquer' })
  return def.body ? { method: def.method, url, payload: {} } : { method: def.method, url }
}

describe('a api sob /v1', () => {
  let db: Db
  let app: FastifyInstance

  beforeAll(async () => {
    db = await migratedDb()
    app = await startTestApp({ db })
  })

  afterAll(async () => {
    await app.close()
    await db.close()
  })

  it.each(routes)('API-01 a rota %s do contrato existe sob /v1', (_name, def) => {
    expect(def.url.startsWith('/v1/')).toBe(true)
    expect(app.hasRoute({ method: def.method, url: def.url })).toBe(true)
  })

  it.each(routes)('API-01 a rota %s responde JSON no formato do contrato, mesmo no erro', async (_name, def) => {
    const response = await app.inject(requestFor(def))

    // 500 seria defeito da api; 501 é a rota cujo slice ainda não entrou.
    expect(response.statusCode).not.toBe(500)
    if (response.statusCode >= 400) {
      expect(response.headers['content-type']).toMatch(/^application\/json/)
      const body = ErrorBodySchema.parse(response.json())
      expect(ERROR_CODES).toContain(body.error.code)
      expect(body.error.code === 'not_implemented').toBe(response.statusCode === 501)
    } else if (response.body !== '') {
      expect(response.headers['content-type']).toMatch(/^application\/json/)
      expect(def.response[response.statusCode]?.safeParse(response.json()).success).toBe(true)
    }
  })

  it.each(['/health', '/content/trail', '/v2/health', '/v1', '/v1/nao-existe'])(
    'API-01 %s não é rota: responde 404 not_found no formato de erro',
    async (url) => {
      const response = await app.inject({ method: 'GET', url })

      expect(response.statusCode).toBe(404)
      expect(ErrorBodySchema.parse(response.json()).error.code).toBe('not_found')
    },
  )

  it('API-01 método que a rota não tem responde 404 not_found', async () => {
    const response = await app.inject({ method: 'DELETE', url: '/v1/content/trail' })

    expect(response.statusCode).toBe(404)
    expect(ErrorBodySchema.parse(response.json()).error.code).toBe('not_found')
  })

  it('API-01 corpo que não é JSON responde 400 validation_error', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      headers: { 'content-type': 'application/json' },
      payload: '{"email": "a@pawnly.test", ',
    })

    expect(response.statusCode).toBe(400)
    expect(ErrorBodySchema.parse(response.json()).error.code).toBe('validation_error')
  })

  it('API-01 corpo acima de 256 KB é recusado com 400 validation_error', async () => {
    // Com sessão válida: sem ela o pedido é recusado antes de o corpo ser lido (API-03).
    const { token } = await signup(app)
    const response = await app.inject({
      method: 'POST',
      url: '/v1/sync',
      headers: { ...bearer(token), 'content-type': 'application/json' },
      payload: JSON.stringify({ tz: 'UTC', events: [], enchimento: 'x'.repeat(257 * 1024) }),
    })

    expect(response.statusCode).toBe(400)
    expect(ErrorBodySchema.parse(response.json()).error.code).toBe('validation_error')
  })
})

describe('tarefas de manutenção', () => {
  let db: Db

  beforeAll(async () => {
    db = await migratedDb()
  })

  afterAll(async () => {
    await db.close()
  })

  it('API-01 runMaintenance roda todas as tarefas, e a falha de uma não impede as outras', async () => {
    const ran: string[] = []
    const app = await startTestApp({
      db,
      setup(instance) {
        instance.addMaintenanceTask('primeira', async () => {
          ran.push('primeira')
        })
        instance.addMaintenanceTask('quebrada', async () => {
          ran.push('quebrada')
          throw new Error('falhou')
        })
        instance.addMaintenanceTask('ultima', async () => {
          ran.push('ultima')
        })
      },
    })

    await expect(app.runMaintenance()).resolves.toBeUndefined()

    expect(ran).toEqual(['primeira', 'quebrada', 'ultima'])
    await app.close()
  })

  it('API-01 startMaintenance roda no boot, repete no intervalo e para quando a api fecha', async () => {
    let runs = 0
    const app = await startTestApp({
      db,
      setup(instance) {
        instance.addMaintenanceTask('conta', async () => {
          runs++
        })
      },
    })

    await app.startMaintenance(20)
    expect(runs).toBe(1)

    await expect.poll(() => runs, { timeout: 5000 }).toBeGreaterThanOrEqual(3)

    await app.close()
    const afterClose = runs
    await new Promise((resolve) => setTimeout(resolve, 120))
    expect(runs).toBe(afterClose)
  })
})
