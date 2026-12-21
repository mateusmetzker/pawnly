import { ErrorBodySchema, ROUTES, type RouteDef, routePath, SessionSchema } from '@pawnly/core'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Db } from '../db'
import {
  bearer,
  DAY,
  HOUR,
  lessonCompleted,
  login,
  OPEN_LIMITS,
  signup,
  sync,
  type TestClock,
  testClock,
} from '../modules/auth/test-support'
import { migratedDb, startTestApp } from '../test/harness'

/** Toda rota do contrato que exige sessão. Rota nova com `auth: true` entra nestes testes sozinha. */
const guarded = (Object.entries(ROUTES) as [string, RouteDef][]).filter(([, def]) => def.auth)

const GAME = {
  gameId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  status: 'in_progress',
  level: 1,
  humanColor: 'white',
  allowTakeback: true,
  moves: ['e2e4'],
  updatedAt: '2026-12-20T15:00:00.000Z',
}

/** Um corpo que a rota aceita: o pedido só pode ser recusado pela sessão, não pelo schema. */
const BODIES: Record<string, unknown> = {
  mePassword: { password: 'senha-nova-2026', currentPassword: 'nao-importa' },
  meDelete: { confirm: true },
  sync: { tz: 'UTC', events: [] },
  meGamePut: GAME,
}

function requestTo(name: string, def: RouteDef, headers: Record<string, string> = {}) {
  const payload = BODIES[name]
  return { method: def.method, url: routePath(def.url), headers, ...(payload ? { payload: payload as object } : {}) }
}

let db: Db
let app: FastifyInstance
let clock: TestClock

beforeAll(async () => {
  db = await migratedDb()
  clock = testClock()
  app = await startTestApp({ db, config: OPEN_LIMITS, clock: clock.now })
})

afterAll(async () => {
  await app.close()
  await db.close()
})

function me(token: string) {
  return app.inject({ method: 'GET', url: '/v1/me', headers: bearer(token) })
}

describe('guarda de sessão em toda rota protegida', () => {
  it('API-03 o contrato tem rotas protegidas e cada uma tem um corpo de teste', () => {
    expect(guarded.map(([name]) => name).sort()).toEqual(
      ['authLogout', 'me', 'meDelete', 'meGameGet', 'meGamePut', 'mePassword', 'sync'].sort(),
    )
    for (const [name, def] of guarded) expect(def.body === undefined || BODIES[name] !== undefined, name).toBe(true)
  })

  it.each(guarded)('API-03 %s sem token responde 401 com o código invalid_token em JSON', async (name, def) => {
    const response = await app.inject(requestTo(name, def))

    expect(response.statusCode).toBe(401)
    expect(response.headers['content-type']).toMatch(/^application\/json/)
    expect(ErrorBodySchema.parse(response.json()).error.code).toBe('invalid_token')
  })

  it.each(guarded)('API-03 %s com token que não existe responde 401 invalid_token', async (name, def) => {
    const invented = 'A'.repeat(43)
    const response = await app.inject(requestTo(name, def, bearer(invented)))

    expect(response.statusCode).toBe(401)
    expect(ErrorBodySchema.parse(response.json()).error.code).toBe('invalid_token')
  })

  it.each(guarded)('API-03 %s com token inválido e corpo inválido responde 401, não 400', async (_name, def) => {
    for (const payload of ['{"inesperado":', '{}', '[1]']) {
      const response = await app.inject({
        method: def.method,
        url: routePath(def.url),
        headers: { ...bearer('nope'), 'content-type': 'application/json' },
        payload,
      })

      expect(response.statusCode, payload).toBe(401)
      expect(response.json().error.code, payload).toBe('invalid_token')
    }
  })

  it.each(guarded)('API-03 %s com token vencido responde 401 invalid_token', async (name, def) => {
    const account = await signup(app)
    clock.advance(30 * DAY)
    try {
      const response = await app.inject(requestTo(name, def, bearer(account.token)))

      expect(response.statusCode).toBe(401)
      expect(ErrorBodySchema.parse(response.json()).error.code).toBe('invalid_token')
    } finally {
      clock.advance(-30 * DAY)
    }
    // de volta ao prazo, o mesmo token ainda valia: o 401 veio do vencimento
    expect((await me(account.token)).statusCode).toBe(200)
  })

  it.each([
    ['outro esquema', (token: string) => `Token ${token}`],
    ['só a palavra Bearer', () => 'Bearer'],
    ['Bearer vazio', () => 'Bearer '],
    ['token com lixo no fim', (token: string) => `Bearer ${token} extra`],
    ['token cortado', (token: string) => `Bearer ${token.slice(0, 20)}`],
    [
      'token com uma letra trocada',
      (token: string) => `Bearer ${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`,
    ],
  ])('API-03 cabeçalho malformado (%s) responde 401 invalid_token', async (_label, header) => {
    const account = await signup(app)

    const response = await app.inject({
      method: 'GET',
      url: '/v1/me',
      headers: { authorization: header(account.token) },
    })

    expect(response.statusCode).toBe(401)
    expect(response.json().error.code).toBe('invalid_token')
  })

  it('API-03 o hash que fica no banco não serve como token', async () => {
    const account = await signup(app)
    const { rows } = await db.query<{ token_hash: string }>('SELECT token_hash FROM sessions WHERE user_id = $1', [
      account.user.id,
    ])

    const response = await me(rows[0]?.token_hash ?? '')

    expect(response.statusCode).toBe(401)
    expect(response.json().error.code).toBe('invalid_token')
  })

  it('API-03 a sessão vale 30 dias fixos: usar o token não renova o prazo', async () => {
    const account = await signup(app)
    try {
      clock.advance(29 * DAY + 23 * HOUR)
      // ainda dentro do prazo, e em uso
      expect((await me(account.token)).statusCode).toBe(200)
      expect((await sync(app, account.token, [])).statusCode).toBe(200)

      clock.advance(HOUR)
      const expired = await me(account.token)
      expect(expired.statusCode).toBe(401)
      expect(expired.json().error.code).toBe('invalid_token')
    } finally {
      clock.advance(-30 * DAY)
    }
  })

  it('API-03 sessão vencida é apagada na manutenção e a que ainda vale fica', async () => {
    const old = await signup(app)
    clock.advance(10 * DAY)
    const recent = SessionSchema.parse((await login(app, old.email, old.password)).json())
    try {
      clock.advance(20 * DAY + 1000)
      await app.runMaintenance()

      const { rows } = await db.query('SELECT 1 FROM sessions WHERE user_id = $1', [old.user.id])
      expect(rows).toHaveLength(1)
      expect((await me(recent.token)).statusCode).toBe(200)
      expect((await me(old.token)).statusCode).toBe(401)
    } finally {
      clock.advance(-(30 * DAY + 1000))
    }
  })

  it('API-03 o token de uma conta excluída responde 401 em toda rota protegida', async () => {
    const account = await signup(app)
    const removed = await app.inject({
      method: 'DELETE',
      url: '/v1/me',
      headers: bearer(account.token),
      payload: { confirm: true },
    })
    expect(removed.statusCode).toBe(204)

    for (const [name, def] of guarded) {
      const response = await app.inject(requestTo(name, def, bearer(account.token)))
      expect(response.statusCode, name).toBe(401)
      expect(response.json().error.code, name).toBe('invalid_token')
    }
  })
})

describe('isolamento entre contas em toda rota protegida', () => {
  it('AUTH-05 com o token de B, nenhuma rota protegida devolve dado de A nem mexe no que é de A', async () => {
    const a = await signup(app)
    const b = await signup(app)
    const doneByA = lessonCompleted('torre-anda')
    await sync(app, a.token, [doneByA])
    const gameOfA = { ...GAME, moves: ['d2d4', 'd7d5'] }
    await app.inject({ method: 'PUT', url: '/v1/me/game', headers: bearer(a.token), payload: gameOfA })

    // B passa por todas as rotas protegidas (o logout e a exclusão ficam por último)
    const order = ['me', 'sync', 'meGameGet', 'meGamePut', 'mePassword', 'authLogout', 'meDelete']
    expect([...order].sort()).toEqual(guarded.map(([name]) => name).sort())
    const bodyOfB: Record<string, unknown> = {
      ...BODIES,
      mePassword: { password: 'senha-nova-de-b', currentPassword: b.password },
      meGamePut: { ...GAME, gameId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', updatedAt: '2027-01-01T00:00:00.000Z' },
    }
    let tokenOfB = b.token
    for (const name of order) {
      const def = ROUTES[name as keyof typeof ROUTES] as RouteDef
      const payload = bodyOfB[name]
      const response = await app.inject({
        method: def.method,
        url: routePath(def.url),
        headers: bearer(tokenOfB),
        ...(payload ? { payload: payload as object } : {}),
      })
      expect(response.statusCode, name).toBeLessThan(300)
      // nenhuma resposta a B cita a conta, o e-mail, o evento, a lição ou a partida de A
      expect(response.body, name).not.toContain(a.user.id)
      expect(response.body, name).not.toContain(a.email)
      expect(response.body, name).not.toContain(doneByA.id)
      expect(response.body, name).not.toContain('"torre-anda":{"step":0,"done":true}')
      expect(response.body, name).not.toContain('d2d4')
      if (name === 'authLogout') {
        // B saiu: entra de novo para a última rota
        tokenOfB = SessionSchema.parse((await login(app, b.email, 'senha-nova-de-b')).json()).token
      }
    }

    // A continua inteira: sessão, senha, progresso e partida
    expect((await me(a.token)).json().user).toMatchObject({ id: a.user.id, email: a.email })
    expect((await login(app, a.email, a.password)).statusCode).toBe(200)
    const progress = await sync(app, a.token, [])
    expect(progress.json().accepted).toEqual([])
    expect(progress.json().state.events).toBe(1)
    expect(progress.json().state.lessons).toEqual({ 'torre-anda': { step: 0, done: true } })
    const game = await app.inject({ method: 'GET', url: '/v1/me/game', headers: bearer(a.token) })
    expect(game.json()).toEqual({ game: gameOfA })
  })

  it('AUTH-05 nenhuma rota do contrato recebe id de conta: nem no caminho, nem na query, nem no corpo', () => {
    for (const [name, def] of Object.entries(ROUTES) as [string, RouteDef][]) {
      expect(def.url, name).not.toMatch(/:user|:account|users\//i)
      for (const schema of [def.params, def.query, def.body]) {
        const shape = (schema as { shape?: Record<string, unknown> } | undefined)?.shape ?? {}
        expect(
          Object.keys(shape).filter((key) => /user|account|owner/i.test(key)),
          name,
        ).toEqual([])
      }
    }
  })
})
