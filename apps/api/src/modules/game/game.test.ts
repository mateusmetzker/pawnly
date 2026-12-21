import { ErrorBodySchema, GamePutResponseSchema, GameResponseSchema, SessionSchema } from '@pawnly/core'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Db } from '../../db'
import { migratedDb, startTestApp } from '../../test/harness'
import { bearer, login, OPEN_LIMITS, signup } from '../auth/test-support'

let db: Db
let app: FastifyInstance

beforeAll(async () => {
  db = await migratedDb()
  app = await startTestApp({ db, config: OPEN_LIMITS })
})

afterAll(async () => {
  await app.close()
  await db.close()
})

function game(overrides: Record<string, unknown> = {}) {
  return {
    gameId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    status: 'in_progress',
    level: 3,
    humanColor: 'white',
    allowTakeback: true,
    moves: ['e2e4', 'e7e5'],
    updatedAt: '2026-12-20T15:00:00.000Z',
    ...overrides,
  }
}

function get(token: string) {
  return app.inject({ method: 'GET', url: '/v1/me/game', headers: bearer(token) })
}

function put(token: string, doc: Record<string, unknown>) {
  return app.inject({ method: 'PUT', url: '/v1/me/game', headers: bearer(token), payload: doc })
}

describe('a partida guardada da conta', () => {
  it('PRG-05 conta sem partida responde game: null', async () => {
    const account = await signup(app)
    const response = await get(account.token)

    expect(response.statusCode).toBe(200)
    expect(GameResponseSchema.parse(response.json())).toEqual({ game: null })
  })

  it('PRG-05 a partida gravada num aparelho é a que o outro aparelho da conta lê', async () => {
    const account = await signup(app)
    const other = SessionSchema.parse((await login(app, account.email, account.password)).json())

    const saved = await put(account.token, game())

    expect(saved.statusCode).toBe(200)
    expect(GamePutResponseSchema.parse(saved.json())).toEqual({ game: game(), applied: true })
    expect((await get(other.token)).json()).toEqual({ game: game() })
  })

  it('PRG-05 vale a cópia mais nova: a mais antiga não é gravada e recebe de volta a que ficou', async () => {
    const account = await signup(app)
    const newer = game({ moves: ['e2e4', 'e7e5', 'g1f3'], updatedAt: '2026-12-20T15:05:00.000Z' })
    await put(account.token, newer)

    const stale = await put(account.token, game({ moves: ['d2d4'], updatedAt: '2026-12-20T15:01:00.000Z' }))

    expect(stale.statusCode).toBe(200)
    expect(stale.json()).toEqual({ game: newer, applied: false })
    expect((await get(account.token)).json()).toEqual({ game: newer })
  })

  it('PRG-05 cópia com o mesmo instante da guardada não a substitui', async () => {
    const account = await signup(app)
    const kept = game()
    await put(account.token, kept)

    const same = await put(account.token, game({ moves: ['d2d4'] }))

    expect(same.json()).toEqual({ game: kept, applied: false })
  })

  it('PRG-05 cópia mais nova substitui a guardada, lance a lance', async () => {
    const account = await signup(app)
    await put(account.token, game())
    const next = game({ moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6'], updatedAt: '2026-12-20T15:00:01.000Z' })

    const saved = await put(account.token, next)

    expect(saved.json()).toEqual({ game: next, applied: true })
    expect((await get(account.token)).json()).toEqual({ game: next })
  })

  it('PRG-05 partida encerrada não é ressuscitada por um aparelho com cópia velha', async () => {
    const account = await signup(app)
    await put(account.token, game())
    const finished = game({ status: 'finished', updatedAt: '2026-12-20T15:10:00.000Z' })
    await put(account.token, finished)

    const old = await put(account.token, game({ updatedAt: '2026-12-20T15:03:00.000Z' }))

    expect(old.json()).toEqual({ game: finished, applied: false })
    expect((await get(account.token)).json().game.status).toBe('finished')
  })

  it.each([
    ['lance que não é UCI', { moves: ['e2e4', 'cavalo f3'] }],
    ['nível fora de 1 a 8', { level: 9 }],
    ['estado desconhecido', { status: 'paused' }],
    ['mais de 1000 lances', { moves: Array(1001).fill('e2e4') }],
    ['instante fora do formato', { updatedAt: 'agora' }],
    ['campo a mais', { userId: 'outra-conta' }],
  ])('PRG-05 partida malformada (%s) é validation_error e não é gravada', async (_case, overrides) => {
    const account = await signup(app)

    const response = await put(account.token, game(overrides))

    expect(response.statusCode).toBe(400)
    expect(ErrorBodySchema.parse(response.json()).error.code).toBe('validation_error')
    expect((await get(account.token)).json()).toEqual({ game: null })
  })
})

describe('a partida de cada conta', () => {
  it('AUTH-05 B não lê a partida de A', async () => {
    const a = await signup(app)
    const b = await signup(app)
    await put(a.token, game())

    expect((await get(b.token)).json()).toEqual({ game: null })
  })

  it('AUTH-05 B gravar a própria partida não sobrescreve a de A, mesmo com o mesmo gameId e mais nova', async () => {
    const a = await signup(app)
    const b = await signup(app)
    await put(a.token, game())

    const fromB = game({ moves: ['d2d4'], updatedAt: '2026-12-21T10:00:00.000Z' })
    expect((await put(b.token, fromB)).json()).toEqual({ game: fromB, applied: true })

    expect((await get(a.token)).json()).toEqual({ game: game() })
    expect((await get(b.token)).json()).toEqual({ game: fromB })
  })

  it.each([
    ['GET', undefined],
    ['PUT', game()],
  ] as const)('API-03 %s /v1/me/game sem token responde 401 invalid_token', async (method, payload) => {
    const response = await app.inject({ method, url: '/v1/me/game', ...(payload ? { payload } : {}) })

    expect(response.statusCode).toBe(401)
    expect(response.json().error.code).toBe('invalid_token')
  })
})
