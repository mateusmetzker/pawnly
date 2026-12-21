import { randomUUID } from 'node:crypto'
import { ErrorBodySchema, SessionSchema, type SyncResponse, SyncResponseSchema } from '@pawnly/core'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Db } from '../../db'
import { migratedDb, startTestApp } from '../../test/harness'
import {
  event,
  lessonCompleted,
  login,
  OPEN_LIMITS,
  signup,
  sync,
  type TestClock,
  testClock,
} from '../auth/test-support'

let db: Db
let app: FastifyInstance
let clock: TestClock

beforeAll(async () => {
  db = await migratedDb()
  // 15:00 UTC de 20/12/2026 é meio-dia em São Paulo
  clock = testClock('2026-12-20T15:00:00.000Z')
  app = await startTestApp({ db, config: OPEN_LIMITS, clock: clock.now })
})

afterAll(async () => {
  await app.close()
  await db.close()
})

async function synced(token: string, events: unknown[], tz?: string): Promise<SyncResponse> {
  const response = await sync(app, token, events, tz)
  expect(response.statusCode).toBe(200)
  return SyncResponseSchema.parse(response.json())
}

describe('sync: enviar eventos e receber o progresso', () => {
  it('RGM-06 a meta marcada e o rating informado sincronizam entre aparelhos sem contar o dia', async () => {
    const account = await signup(app)
    await synced(account.token, [
      event('roadmap.goal_marked', { goalId: 'p1-pecas', done: true }),
      event('roadmap.rating_set', { rating: 1500 }),
    ])
    const other = await synced(account.token, [])
    expect(other.snapshot.roadmap).toEqual({ goals: ['p1-pecas'], rating: 1500 })
    expect(other.snapshot.streak.activeToday).toBe(false)
  })

  it('PRG-05 o evento enviado entra no progresso que o servidor devolve', async () => {
    const account = await signup(app)
    const done = lessonCompleted('torre-anda')

    const result = await synced(account.token, [done])

    expect(result.accepted).toEqual([done.id])
    expect(result.rejected).toEqual([])
    expect(result.state.events).toBe(1)
    expect(result.state.activeDates).toEqual(['2026-12-20'])
    expect(result.state.lessons).toEqual({ 'torre-anda': { step: 0, done: true } })
    expect(result.snapshot.today).toBe('2026-12-20')
    expect(result.snapshot.streak).toEqual({ current: 1, best: 1, activeToday: true })
    // a trilha de teste tem 3 lições: a primeira concluída libera a segunda
    expect(result.snapshot.lessons.done).toBe(1)
    expect(result.snapshot.lessons.total).toBe(3)
    expect(result.snapshot.lessons.next).toBe('bispo-anda')
    expect(result.snapshot.lessons.items['bispo-anda']?.state).toBe('available')
    expect(result.snapshot.lessons.items['dama-anda']).toEqual({ state: 'locked', step: 0, requires: 'bispo-anda' })
  })

  it('PRG-05 outro aparelho da mesma conta recebe o mesmo progresso e a mesma sequência', async () => {
    const account = await signup(app)
    const first = await synced(account.token, [
      lessonCompleted('torre-anda', '2026-12-19T15:00:00.000Z'),
      lessonCompleted('bispo-anda', '2026-12-20T14:00:00.000Z'),
      event(
        'puzzle.solved',
        { puzzleId: 'p1', puzzleRating: 600, misses: 0, hintUsed: false },
        '2026-12-20T14:30:00.000Z',
      ),
    ])
    expect(first.snapshot.streak.current).toBe(2)

    // o segundo aparelho entra na conta e só pede o progresso, sem evento nenhum
    const device = SessionSchema.parse((await login(app, account.email, account.password)).json())
    const second = await synced(device.token, [])

    expect(second.state).toEqual(first.state)
    expect(second.snapshot).toEqual(first.snapshot)
    expect(second.snapshot.streak).toEqual({ current: 2, best: 2, activeToday: true })
    expect(second.snapshot.lessons.done).toBe(2)
    expect(second.snapshot.puzzles.solved).toBe(1)
    expect(second.accepted).toEqual([])
  })

  it('PRG-05 o que um aparelho envia depois aparece no outro', async () => {
    const account = await signup(app)
    const device = SessionSchema.parse((await login(app, account.email, account.password)).json())
    await synced(account.token, [lessonCompleted('torre-anda')])

    const fromSecond = await synced(device.token, [lessonCompleted('bispo-anda')])
    const backOnFirst = await synced(account.token, [])

    expect(fromSecond.snapshot.lessons.done).toBe(2)
    expect(backOnFirst.snapshot).toEqual(fromSecond.snapshot)
  })

  it('PRG-06 o mesmo evento enviado duas vezes conta uma vez só', async () => {
    const account = await signup(app)
    const done = lessonCompleted('torre-anda')
    const solved = event('puzzle.solved', { puzzleId: 'p1', puzzleRating: 600, misses: 0, hintUsed: false })

    const first = await synced(account.token, [done, solved])
    // a resposta se perdeu e o aparelho manda o lote de novo
    const again = await synced(account.token, [done, solved])

    expect(again.accepted).toEqual([done.id, solved.id])
    expect(again.state.events).toBe(2)
    expect(again.state).toEqual(first.state)
    expect(again.state.puzzles.solved).toEqual({ p1: 'clean' })
    expect(again.snapshot.puzzles.solved).toBe(1)
    expect(again.snapshot.streak.current).toBe(1)
    const stored = await db.query('SELECT 1 FROM events WHERE user_id = $1', [account.user.id])
    expect(stored.rows).toHaveLength(2)
  })

  it('PRG-06 o mesmo evento repetido dentro do lote conta uma vez só', async () => {
    const account = await signup(app)
    const solved = event('puzzle.solved', { puzzleId: 'p1', puzzleRating: 600, misses: 0, hintUsed: false })

    const result = await synced(account.token, [solved, solved, { ...solved }])

    expect(result.accepted).toEqual([solved.id])
    expect(result.state.events).toBe(1)
    expect(result.snapshot.puzzles.solved).toBe(1)
  })

  it('PRG-06 um lote reenviado com eventos novos junto grava só os novos', async () => {
    const account = await signup(app)
    const first = lessonCompleted('torre-anda', '2026-12-20T13:00:00.000Z')
    const second = lessonCompleted('bispo-anda', '2026-12-20T14:00:00.000Z')
    await synced(account.token, [first])

    const result = await synced(account.token, [first, second])

    expect(result.accepted).toEqual([first.id, second.id])
    expect(result.state.events).toBe(2)
    expect(result.snapshot.lessons.done).toBe(2)
  })

  it('PRG-06 a ordem de chegada não muda o resultado: evento antigo que chega depois entra no lugar certo', async () => {
    const inOrder = await signup(app)
    const late = await signup(app)
    const older = () => event('lesson.step_done', { lessonId: 'torre-anda', step: 1 }, '2026-12-20T13:00:00.000Z')
    const newer = () => lessonCompleted('torre-anda', '2026-12-20T14:00:00.000Z')

    const expected = await synced(inOrder.token, [older(), newer()])
    // no outro aparelho o evento mais novo chega primeiro, e o antigo só depois (ficou offline)
    await synced(late.token, [newer()])
    const result = await synced(late.token, [older()])

    expect(result.state.lessons).toEqual(expected.state.lessons)
    expect(result.state.lessons).toEqual({ 'torre-anda': { step: 0, done: true } })
  })

  it('PRG-06 o dia da atividade é o que o aparelho gravou, não o do relógio do servidor', async () => {
    const account = await signup(app)
    // 23:30 de 19/12 em São Paulo já é 02:30 de 20/12 em UTC
    const lateNight = lessonCompleted('torre-anda', '2026-12-20T02:30:00.000Z', '2026-12-19')

    const result = await synced(account.token, [lateNight])

    expect(result.state.activeDates).toEqual(['2026-12-19'])
    // hoje (20/12 em São Paulo) ainda não teve atividade; a sequência de ontem segue valendo
    expect(result.snapshot.streak).toEqual({ current: 1, best: 1, activeToday: false })
  })

  it('PRG-06 "hoje" é o dia no fuso de quem pede; fuso desconhecido vira UTC', async () => {
    const account = await signup(app)
    clock.set('2026-12-21T02:30:00.000Z')
    try {
      expect((await synced(account.token, [], 'America/Sao_Paulo')).snapshot.today).toBe('2026-12-20')
      expect((await synced(account.token, [], 'UTC')).snapshot.today).toBe('2026-12-21')
      expect((await synced(account.token, [], 'Asia/Tokyo')).snapshot.today).toBe('2026-12-21')
      expect((await synced(account.token, [], 'Marte/Olympus')).snapshot.today).toBe('2026-12-21')
    } finally {
      clock.set('2026-12-20T15:00:00.000Z')
    }
  })

  it('PRG-06 um dia inteiro sem atividade zera a sequência no próximo pedido', async () => {
    const account = await signup(app)
    await synced(account.token, [lessonCompleted('torre-anda', '2026-12-18T15:00:00.000Z')])

    // hoje é dia 20 e o dia 19 passou em branco
    const result = await synced(account.token, [])

    expect(result.snapshot.streak).toEqual({ current: 0, best: 1, activeToday: false })
  })
})

describe('sync: eventos recusados', () => {
  it.each([
    ['payload fora do schema', () => event('lesson.completed', { lessonId: 'torre-anda', extra: true })],
    ['tipo desconhecido', () => event('lesson.exploded', { lessonId: 'torre-anda' })],
    [
      'dia local a mais de 1 dia do instante',
      () => lessonCompleted('torre-anda', '2026-12-20T15:00:00.000Z', '2026-12-25'),
    ],
    ['instante que não é ISO em UTC', () => ({ ...lessonCompleted('torre-anda'), occurredAt: '20/12/2026 15:00' })],
    ['dia local que não existe', () => ({ ...lessonCompleted('torre-anda'), localDate: '2026-02-30' })],
    ['sem envelope', () => ({ id: randomUUID() })],
    [
      'rating de quebra-cabeça negativo',
      () => event('puzzle.solved', { puzzleId: 'p1', puzzleRating: -5, misses: 0, hintUsed: false }),
    ],
    ['id de conteúdo com nome reservado', () => event('lesson.completed', { lessonId: '__proto__' })],
  ])('PRG-06 evento inválido (%s) volta em rejected com invalid_event e os outros seguem', async (_case, bad) => {
    const account = await signup(app)
    const good = lessonCompleted('torre-anda')
    const invalid = bad()

    const result = await synced(account.token, [invalid, good])

    expect(result.rejected).toEqual([{ id: invalid.id, code: 'invalid_event' }])
    expect(result.accepted).toEqual([good.id])
    expect(result.state.events).toBe(1)
    // o recusado não fica guardado: o próximo pedido não o traz
    const stored = await db.query<{ id: string }>('SELECT id FROM events WHERE user_id = $1', [account.user.id])
    expect(stored.rows.map((row) => row.id)).toEqual([good.id])
  })

  it('PRG-06 payload com mais de 2 KB é recusado', async () => {
    const account = await signup(app)
    const huge = event('opening.line_completed', { openingId: 'italiana', variationId: 'x'.repeat(64) })
    const padded = { ...huge, payload: { ...huge.payload, enchimento: 'y'.repeat(3000) } }

    const result = await synced(account.token, [padded])

    expect(result.rejected).toEqual([{ id: padded.id, code: 'invalid_event' }])
    expect(result.state.events).toBe(0)
  })

  it.each([
    ['sem fuso', { events: [] }],
    ['sem a lista de eventos', { tz: 'UTC' }],
    ['evento sem id', { tz: 'UTC', events: [{ kind: 'lesson.completed' }] }],
    ['id que não é UUID', { tz: 'UTC', events: [{ id: '123' }] }],
    ['campo a mais', { tz: 'UTC', events: [], userId: 'outra-conta' }],
    ['mais de 200 eventos', { tz: 'UTC', events: Array.from({ length: 201 }, () => lessonCompleted('torre-anda')) }],
  ])('PRG-06 pedido de sync malformado (%s) é validation_error e nada é gravado', async (_case, payload) => {
    const account = await signup(app)
    const response = await app.inject({
      method: 'POST',
      url: '/v1/sync',
      headers: { authorization: `Bearer ${account.token}` },
      payload,
    })

    expect(response.statusCode).toBe(400)
    expect(ErrorBodySchema.parse(response.json()).error.code).toBe('validation_error')
    expect((await db.query('SELECT 1 FROM events WHERE user_id = $1', [account.user.id])).rows).toHaveLength(0)
  })

  it('PRG-06 um lote de 200 eventos entra inteiro', async () => {
    const account = await signup(app)
    const events = Array.from({ length: 200 }, (_, index) =>
      event('puzzle.solved', { puzzleId: `p${index}`, puzzleRating: 400, misses: 1, hintUsed: false }),
    )

    const result = await synced(account.token, events)

    expect(result.accepted).toHaveLength(200)
    expect(result.state.events).toBe(200)
    expect(result.snapshot.puzzles.solved).toBe(200)
  })
})

describe('sync: cada conta só vê o que é dela', () => {
  it('AUTH-05 os eventos de A nunca aparecem no progresso de B', async () => {
    const a = await signup(app)
    const b = await signup(app)
    await synced(a.token, [lessonCompleted('torre-anda'), lessonCompleted('bispo-anda')])

    const result = await synced(b.token, [])

    expect(result.state.events).toBe(0)
    expect(result.state.lessons).toEqual({})
    expect(result.snapshot.streak.current).toBe(0)
  })

  it('AUTH-05 o mesmo id de evento em duas contas não se mistura: cada uma tem o seu', async () => {
    const a = await signup(app)
    const b = await signup(app)
    const shared = lessonCompleted('torre-anda')
    await synced(a.token, [shared])

    // B manda um evento com o MESMO id e outro conteúdo: não lê nem sobrescreve o de A
    const forged = { ...shared, payload: { lessonId: 'dama-anda' } }
    const fromB = await synced(b.token, [forged])
    const fromA = await synced(a.token, [])

    expect(fromB.state.lessons).toEqual({ 'dama-anda': { step: 0, done: true } })
    expect(fromA.state.lessons).toEqual({ 'torre-anda': { step: 0, done: true } })
  })

  it('API-03 sync sem token responde 401 invalid_token e não grava nada', async () => {
    const before = await db.query<{ n: number }>('SELECT count(*) AS n FROM events')
    const response = await app.inject({
      method: 'POST',
      url: '/v1/sync',
      payload: { tz: 'UTC', events: [lessonCompleted('torre-anda')] },
    })

    expect(response.statusCode).toBe(401)
    expect(response.json().error.code).toBe('invalid_token')
    const after = await db.query<{ n: number }>('SELECT count(*) AS n FROM events')
    expect(after.rows[0]?.n).toBe(before.rows[0]?.n)
  })
})
