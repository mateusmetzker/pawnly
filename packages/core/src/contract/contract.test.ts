import { describe, expect, it } from 'vitest'
import {
  ERROR_CODES,
  ErrorBodySchema,
  PuzzlesNextQuerySchema,
  parseExclude,
  SignupBodySchema,
  SyncBodySchema,
} from './api'
import { LessonSchema } from './content'
import { MAX_PAYLOAD_BYTES, PawnlyEventSchema, validateEvent } from './events'
import { GameDocSchema } from './game'
import { LocalDateSchema, UciSchema } from './primitives'
import { emptyProgressState, ProgressStateSchema } from './progress'
import { ROUTES, routePath } from './routes'

const EVENT = {
  id: '5b0e0a8e-9f1b-4c7a-8d2e-3f4a5b6c7d8e',
  kind: 'lesson.completed',
  payload: { lessonId: 'o-peao' },
  occurredAt: '2026-12-21T02:30:00.000Z',
  localDate: '2026-12-20',
  tz: 'America/Sao_Paulo',
} as const

describe('validateEvent', () => {
  it('PRG-01 aceita o evento de cada atividade com o dia local do aparelho', () => {
    const id = EVENT.id
    const base = { id, occurredAt: EVENT.occurredAt, localDate: EVENT.localDate, tz: EVENT.tz }
    const events = [
      { ...base, kind: 'lesson.step_done', payload: { lessonId: 'o-peao', step: 0 } },
      { ...base, kind: 'lesson.completed', payload: { lessonId: 'o-peao' } },
      { ...base, kind: 'puzzle.solved', payload: { puzzleId: '00sHx', puzzleRating: 640, misses: 1, hintUsed: false } },
      {
        ...base,
        kind: 'opening.training_started',
        payload: { openingId: 'italiana', variationId: 'giuoco', chosen: true },
      },
      { ...base, kind: 'opening.line_completed', payload: { openingId: 'italiana', variationId: 'giuoco' } },
      {
        ...base,
        kind: 'game.finished',
        payload: { gameId: id, level: 8, color: 'black', result: 'draw', reason: 'threefold', plies: 91 },
      },
    ]
    for (const event of events) expect(validateEvent(event), event.kind).toEqual({ ok: true, event })
  })

  it('PRG-01 o dia local pode estar um dia antes ou depois da data UTC, e não mais que isso', () => {
    expect(validateEvent({ ...EVENT, localDate: '2026-12-20' }).ok).toBe(true)
    expect(validateEvent({ ...EVENT, localDate: '2026-12-21' }).ok).toBe(true)
    expect(validateEvent({ ...EVENT, localDate: '2026-12-22' }).ok).toBe(true)
    expect(validateEvent({ ...EVENT, localDate: '2026-12-19' })).toEqual({ ok: false, code: 'invalid_event' })
    expect(validateEvent({ ...EVENT, localDate: '2026-12-23' })).toEqual({ ok: false, code: 'invalid_event' })
  })

  it('PRG-01 recusa evento com envelope, tipo ou payload fora do contrato', () => {
    const game = { gameId: EVENT.id, level: 1, color: 'white', result: 'win', reason: 'checkmate', plies: 1 }
    const bad: unknown[] = [
      null,
      {},
      { ...EVENT, id: 'nao-e-uuid' },
      { ...EVENT, kind: 'coisa.nova' },
      { ...EVENT, payload: {} },
      { ...EVENT, payload: { lessonId: 'o-peao', extra: 1 } },
      { ...EVENT, payload: { lessonId: 'id com espaço' } },
      { ...EVENT, payload: { lessonId: 'x'.repeat(65) } },
      { ...EVENT, occurredAt: '2026-12-21 02:30' },
      { ...EVENT, localDate: '2026-02-30' },
      { ...EVENT, localDate: '20/12/2026' },
      { ...EVENT, tz: '' },
      { ...EVENT, userId: 'alguém' },
      { ...EVENT, kind: 'game.finished', payload: { ...game, level: 9 } },
      { ...EVENT, kind: 'game.finished', payload: { ...game, reason: 'tempo' } },
      { ...EVENT, kind: 'lesson.step_done', payload: { lessonId: 'o-peao', step: -1 } },
    ]
    for (const event of bad) {
      expect(validateEvent(event), JSON.stringify(event)).toEqual({ ok: false, code: 'invalid_event' })
    }
  })

  it('PRG-01 recusa evento cujo id de conteúdo é um nome que todo objeto já tem', () => {
    for (const lessonId of ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf']) {
      expect(validateEvent({ ...EVENT, payload: { lessonId } }), lessonId).toEqual({ ok: false, code: 'invalid_event' })
    }
    expect(validateEvent({ ...EVENT, payload: { lessonId: 'construtor' } }).ok).toBe(true)
  })

  it('PRG-01 nenhum payload válido passa de 2 KB', () => {
    const biggest = {
      ...EVENT,
      kind: 'opening.training_started',
      payload: { openingId: 'a'.repeat(64), variationId: 'b'.repeat(64), chosen: false },
    }
    const parsed = PawnlyEventSchema.parse(biggest)
    expect(JSON.stringify(parsed.payload).length).toBeLessThan(MAX_PAYLOAD_BYTES)
  })
})

describe('formas do contrato', () => {
  it('PRG-01 a data local é uma data de calendário de verdade', () => {
    expect(LocalDateSchema.safeParse('2028-02-29').success).toBe(true)
    expect(LocalDateSchema.safeParse('2027-02-29').success).toBe(false)
    expect(LocalDateSchema.safeParse('2026-13-01').success).toBe(false)
    expect(LocalDateSchema.safeParse('2026-1-1').success).toBe(false)
  })

  it('PLY-02 o lance UCI tem origem, destino e só as quatro peças de promoção', () => {
    for (const uci of ['g1f3', 'e7e8q', 'a2a1n']) expect(UciSchema.safeParse(uci).success, uci).toBe(true)
    for (const uci of ['g1', 'i1a2', 'e7e8k', 'e7e8Q', 'g1-f3', '']) {
      expect(UciSchema.safeParse(uci).success, uci).toBe(false)
    }
  })

  it('PRG-02 o estado vazio começa sem dias ativos e com o rating em 600', () => {
    const state = emptyProgressState()
    expect(ProgressStateSchema.parse(state)).toEqual(state)
    expect(state.activeDates).toEqual([])
    expect(state.puzzles.rating).toBe(600)
  })

  it('LES-04 o contrato da lição limita a dica a 140 caracteres', () => {
    const step = {
      fen: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1',
      instruction: 'Avance.',
      expected: ['e2e4'],
      hint: 'x'.repeat(140),
      success: 'Boa!',
    }
    const lesson = { id: 'o-peao', title: 'O peão', minutes: 3, icon: 'pawn', steps: [step] }
    expect(LessonSchema.safeParse(lesson).success).toBe(true)
    expect(LessonSchema.safeParse({ ...lesson, steps: [{ ...step, hint: 'x'.repeat(141) }] }).success).toBe(false)
  })

  it('MAS-03 o contrato da lição limita a frase de acerto a 100 caracteres', () => {
    const step = {
      fen: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1',
      instruction: 'Avance.',
      expected: ['e2e4'],
      hint: 'Dica.',
      success: 'x'.repeat(100),
    }
    const lesson = { id: 'o-peao', title: 'O peão', minutes: 3, icon: 'pawn', steps: [step] }
    expect(LessonSchema.safeParse(lesson).success).toBe(true)
    expect(LessonSchema.safeParse({ ...lesson, steps: [{ ...step, success: 'x'.repeat(101) }] }).success).toBe(false)
  })

  it('PLY-02 a partida guardada só aceita lances em UCI e níveis de 1 a 8', () => {
    const doc = {
      gameId: EVENT.id,
      status: 'in_progress',
      level: 3,
      humanColor: 'white',
      allowTakeback: true,
      moves: ['e2e4', 'e7e5'],
      updatedAt: '2026-12-20T12:00:00.000Z',
    }
    expect(GameDocSchema.safeParse(doc).success).toBe(true)
    expect(GameDocSchema.safeParse({ ...doc, moves: ['e4'] }).success).toBe(false)
    expect(GameDocSchema.safeParse({ ...doc, level: 0 }).success).toBe(false)
    expect(GameDocSchema.safeParse({ ...doc, fen: 'x' }).success).toBe(false)
  })
})

describe('rotas e corpos da API', () => {
  it('API-01 toda rota do contrato fica sob /v1 e não se repete', () => {
    const seen = new Set<string>()
    for (const [name, route] of Object.entries(ROUTES)) {
      expect(route.url.startsWith('/v1/'), name).toBe(true)
      const key = `${route.method} ${route.url}`
      expect(seen.has(key), key).toBe(false)
      seen.add(key)
    }
    expect(seen.size).toBe(20)
  })

  it('API-01 as rotas de conta, sync e partida exigem sessão; as de conteúdo e de entrar não', () => {
    const withAuth = Object.entries(ROUTES)
      .filter(([, route]) => route.auth)
      .map(([name]) => name)
      .sort()
    expect(withAuth).toEqual(['authLogout', 'me', 'meDelete', 'meGameGet', 'meGamePut', 'mePassword', 'sync'])
  })

  it('API-01 o erro tem sempre código e mensagem, e o código é um dos conhecidos', () => {
    expect(ErrorBodySchema.safeParse({ error: { code: 'not_found', message: 'Lesson not found' } }).success).toBe(true)
    expect(
      ErrorBodySchema.safeParse({
        error: { code: 'too_many_attempts', message: 'x', details: { retryAfterSec: 900 } },
      }).success,
    ).toBe(true)
    expect(ErrorBodySchema.safeParse({ error: { code: 'outro', message: 'x' } }).success).toBe(false)
    expect(ErrorBodySchema.safeParse({ message: 'x' }).success).toBe(false)
    expect(ERROR_CODES).toContain('invalid_token')
    expect(ERROR_CODES).toContain('not_implemented')
  })

  it('API-01 routePath troca os parâmetros do caminho', () => {
    expect(routePath(ROUTES.contentLesson.url, { id: 'o-peao' })).toBe('/v1/content/lessons/o-peao')
    expect(routePath(ROUTES.health.url)).toBe('/v1/health')
    expect(() => routePath(ROUTES.contentLesson.url)).toThrow(/id/)
  })

  it('API-01 o pedido de quebra-cabeças aceita rating de 600 a 2000, até 20 itens e até 200 ids em exclude', () => {
    expect(PuzzlesNextQuerySchema.parse({ rating: '640' })).toEqual({ rating: 640, count: 20 })
    expect(PuzzlesNextQuerySchema.parse({ rating: '2000', count: '5', exclude: 'a,b' })).toEqual({
      rating: 2000,
      count: 5,
      exclude: 'a,b',
    })
    expect(PuzzlesNextQuerySchema.safeParse({ rating: '599' }).success).toBe(false)
    expect(PuzzlesNextQuerySchema.safeParse({ rating: '2001' }).success).toBe(false)
    expect(PuzzlesNextQuerySchema.safeParse({ rating: '640', count: '21' }).success).toBe(false)
    expect(PuzzlesNextQuerySchema.safeParse({}).success).toBe(false)
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`).join(',')
    expect(PuzzlesNextQuerySchema.safeParse({ rating: '640', exclude: ids(200) }).success).toBe(true)
    expect(PuzzlesNextQuerySchema.safeParse({ rating: '640', exclude: ids(201) }).success).toBe(false)
    expect(parseExclude('a,b,c')).toEqual(['a', 'b', 'c'])
    expect(parseExclude(undefined)).toEqual([])
    expect(parseExclude('')).toEqual([])
  })

  it('API-01 o cadastro exige e-mail válido, senha de 8 a 128 e a idade confirmada', () => {
    const ok = { email: 'ana@exemplo.com', password: '12345678', age13: true }
    expect(SignupBodySchema.safeParse(ok).success).toBe(true)
    expect(SignupBodySchema.safeParse({ ...ok, password: '1234567' }).success).toBe(false)
    expect(SignupBodySchema.safeParse({ ...ok, password: 'x'.repeat(129) }).success).toBe(false)
    expect(SignupBodySchema.safeParse({ ...ok, email: 'sem-arroba' }).success).toBe(false)
    expect(SignupBodySchema.safeParse({ ...ok, age13: false }).success).toBe(false)
    expect(SignupBodySchema.safeParse({ email: ok.email, password: ok.password }).success).toBe(false)
  })

  it('API-01 o lote do sync leva até 200 eventos e cada item precisa ao menos do id', () => {
    const event = { ...EVENT }
    expect(SyncBodySchema.safeParse({ tz: 'UTC', events: [] }).success).toBe(true)
    expect(SyncBodySchema.safeParse({ tz: 'UTC', events: [event, { id: EVENT.id, kind: 'quebrado' }] }).success).toBe(
      true,
    )
    expect(SyncBodySchema.safeParse({ tz: 'UTC', events: [{ kind: 'lesson.completed' }] }).success).toBe(false)
    expect(SyncBodySchema.safeParse({ tz: 'UTC', events: Array.from({ length: 201 }, () => event) }).success).toBe(
      false,
    )
    expect(SyncBodySchema.safeParse({ events: [] }).success).toBe(false)
  })
})
