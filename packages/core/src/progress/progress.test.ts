import { describe, expect, it, vi } from 'vitest'
import { type EventKind, type EventPayload, type PawnlyEvent, validateEvent } from '../contract/events'
import { emptyProgressState } from '../contract/progress'
import { seededRng } from '../random'
import { celebrations } from './celebrations'
import { addDays, daysBetween, localDateOf, msUntilNextLocalDay, normalizeTz, weekdayOf } from './dates'
import { newEvent } from './event'
import { foldEvents } from './fold'
import { levelOf } from './level'
import { buildSnapshot, EMPTY_TRAIL } from './snapshot'
import { calendarOf, streakOn, weekOf } from './streak'

// O S3 entrega a regra do rating; aqui o ganho é fixo para provar o que o fold faz com ele.
vi.mock('../puzzles/rating', () => ({
  ratingDelta: (_player: number, _puzzle: number, outcome: string) => (outcome === 'clean' ? 12 : 0),
}))

const SP = 'America/Sao_Paulo'
const rng = seededRng(7)

function ev<K extends EventKind>(kind: K, payload: EventPayload<K>, iso: string, tz = SP): PawnlyEvent {
  return newEvent(kind, payload, { now: new Date(iso), tz, random: rng }) as PawnlyEvent
}

const lessonDone = (lessonId: string, iso: string, tz = SP) => ev('lesson.completed', { lessonId }, iso, tz)
const puzzle = (puzzleId: string, iso: string, extra: Partial<EventPayload<'puzzle.solved'>> = {}) =>
  ev('puzzle.solved', { puzzleId, puzzleRating: 600, misses: 0, hintUsed: false, ...extra }, iso)

const TRAIL = {
  levels: [
    { id: 'iniciante', lessons: [{ id: 'a' }, { id: 'b' }] },
    { id: 'intermediario', lessons: [{ id: 'c' }] },
  ],
}

describe('o dia da atividade', () => {
  it('PRG-01 o dia é o do fuso da pessoa, não o do UTC', () => {
    // 23:30 de 20/12 em São Paulo já é 02:30 de 21/12 em UTC
    const instant = '2026-12-21T02:30:00.000Z'
    expect(localDateOf(instant, SP)).toBe('2026-12-20')
    expect(localDateOf(instant, 'UTC')).toBe('2026-12-21')
    expect(localDateOf(instant, 'Asia/Tokyo')).toBe('2026-12-21')
    expect(localDateOf('2026-12-20T14:00:00.000Z', 'Pacific/Kiritimati')).toBe('2026-12-21')
  })

  it('PRG-01 fuso desconhecido vira UTC', () => {
    expect(normalizeTz('Marte/Olympus')).toBe('UTC')
    expect(normalizeTz(undefined)).toBe('UTC')
    expect(normalizeTz(SP)).toBe(SP)
    expect(localDateOf('2026-12-21T02:30:00.000Z', 'Marte/Olympus')).toBe('2026-12-21')
  })

  it('PRG-01 o evento novo grava o instante, o dia local e o fuso do aparelho', () => {
    const event = newEvent(
      'lesson.completed',
      { lessonId: 'o-peao' },
      { now: new Date('2026-12-21T02:30:00.000Z'), tz: SP, random: seededRng(1) },
    )
    expect(event).toEqual({
      id: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/),
      kind: 'lesson.completed',
      payload: { lessonId: 'o-peao' },
      occurredAt: '2026-12-21T02:30:00.000Z',
      localDate: '2026-12-20',
      tz: SP,
    })
    expect(validateEvent(event)).toEqual({ ok: true, event })
  })

  it('PRG-01 dois eventos novos nunca têm o mesmo id', () => {
    const random = seededRng(99)
    const ids = new Set(
      Array.from(
        { length: 500 },
        () => newEvent('lesson.completed', { lessonId: 'x' }, { now: 0, tz: 'UTC', random }).id,
      ),
    )
    expect(ids.size).toBe(500)
  })

  it('PRG-01 newEvent recusa payload fora do contrato', () => {
    expect(() =>
      newEvent('lesson.completed', { lessonId: 'id com espaço' }, { now: 0, tz: 'UTC', random: seededRng(1) }),
    ).toThrow()
  })

  it('PRG-01 contas de calendário: somar dias, diferença e dia da semana', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29')
    expect(daysBetween('2026-12-20', '2026-12-25')).toBe(5)
    expect(daysBetween('2026-12-25', '2026-12-20')).toBe(-5)
    expect(weekdayOf('2026-12-21')).toBe(0) // segunda
    expect(weekdayOf('2026-12-20')).toBe(6) // domingo
  })

  it('PRG-03 sabe quanto falta para o dia virar no fuso da pessoa', () => {
    // 23:30 em São Paulo: faltam 30 minutos
    const start = Date.parse('2026-12-21T02:30:00.000Z')
    const ms = msUntilNextLocalDay(start, SP)
    expect(ms).toBeGreaterThan(29 * 60_000)
    expect(ms).toBeLessThanOrEqual(30 * 60_000 + 1000)
    expect(localDateOf(start + ms, SP)).toBe('2026-12-21')
  })
})

describe('foldEvents: do log ao estado', () => {
  it('PRG-01 lição concluída, quebra-cabeça resolvido, linha de abertura e partida terminada contam o dia', () => {
    const cases: PawnlyEvent[] = [
      lessonDone('a', '2026-12-01T15:00:00.000Z'),
      puzzle('p1', '2026-12-02T15:00:00.000Z'),
      ev('opening.line_completed', { openingId: 'italiana', variationId: 'giuoco' }, '2026-12-03T15:00:00.000Z'),
      ev(
        'game.finished',
        {
          gameId: '11111111-1111-4111-8111-111111111111',
          level: 1,
          color: 'white',
          result: 'win',
          reason: 'checkmate',
          plies: 30,
        },
        '2026-12-04T15:00:00.000Z',
      ),
    ]
    for (const event of cases) {
      expect(foldEvents([event]).activeDates, event.kind).toEqual([event.localDate])
    }
    expect(foldEvents(cases).activeDates).toEqual(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'])
  })

  it('PRG-01 passo de lição e começo de treino não contam o dia', () => {
    const state = foldEvents([
      ev('lesson.step_done', { lessonId: 'a', step: 0 }, '2026-12-01T15:00:00.000Z'),
      ev(
        'opening.training_started',
        { openingId: 'italiana', variationId: 'giuoco', chosen: false },
        '2026-12-01T16:00:00.000Z',
      ),
    ])
    expect(state.activeDates).toEqual([])
    expect(state.events).toBe(2)
  })

  it('PRG-01 a atividade das 23:30 conta no dia da pessoa, mesmo com o UTC já no dia seguinte', () => {
    const state = foldEvents([lessonDone('a', '2026-12-21T02:30:00.000Z', SP)])
    expect(state.activeDates).toEqual(['2026-12-20'])
  })

  it('PRG-02 a segunda atividade do mesmo dia não muda os dias ativos', () => {
    const state = foldEvents([
      lessonDone('a', '2026-12-01T12:00:00.000Z'),
      lessonDone('b', '2026-12-01T18:00:00.000Z'),
      puzzle('p1', '2026-12-01T19:00:00.000Z'),
    ])
    expect(state.activeDates).toEqual(['2026-12-01'])
  })

  it('PRG-02 o mesmo evento enviado duas vezes entra uma vez só', () => {
    const event = lessonDone('a', '2026-12-01T12:00:00.000Z')
    const game = ev(
      'game.finished',
      {
        gameId: '22222222-2222-4222-8222-222222222222',
        level: 2,
        color: 'black',
        result: 'loss',
        reason: 'resignation',
        plies: 12,
      },
      '2026-12-01T13:00:00.000Z',
    )
    const once = foldEvents([event, game])
    const twice = foldEvents([event, game, event, game])
    expect(twice).toEqual(once)
    expect(twice.events).toBe(2)
    expect(twice.games).toMatchObject({ played: 1, losses: 1 })
  })

  it('PRG-02 o estado não depende da ordem de chegada dos eventos', () => {
    const events = [
      ev('lesson.step_done', { lessonId: 'a', step: 0 }, '2026-12-01T12:00:00.000Z'),
      ev('lesson.step_done', { lessonId: 'a', step: 1 }, '2026-12-01T12:01:00.000Z'),
      lessonDone('a', '2026-12-01T12:02:00.000Z'),
      puzzle('p1', '2026-12-02T12:00:00.000Z'),
      puzzle('p2', '2026-12-03T12:00:00.000Z', { misses: 2 }),
      ev('lesson.step_done', { lessonId: 'b', step: 0 }, '2026-12-03T13:00:00.000Z'),
    ]
    const expected = foldEvents(events)
    expect(foldEvents([...events].reverse())).toEqual(expected)
    expect(foldEvents([events[3], events[0], events[5], events[2], events[4], events[1]])).toEqual(expected)
  })

  it('PRG-01 evento de tipo desconhecido ou fora do contrato é pulado', () => {
    const good = lessonDone('a', '2026-12-01T12:00:00.000Z')
    const state = foldEvents([
      good,
      { ...good, id: '33333333-3333-4333-8333-333333333333', kind: 'coisa.nova', payload: {} },
      { ...good, id: '44444444-4444-4444-8444-444444444444', payload: { lessonId: 5 } },
      null,
      'texto',
    ])
    expect(state.events).toBe(1)
    expect(state.activeDates).toEqual(['2026-12-01'])
  })

  it('PRG-01 evento forjado com id reservado não entra no estado nem contamina outros objetos', () => {
    const good = ev('lesson.step_done', { lessonId: 'a', step: 0 }, '2026-12-01T12:00:00.000Z')
    const state = foldEvents([
      good,
      { ...good, id: '55555555-5555-4555-8555-555555555555', payload: { lessonId: '__proto__', step: 3 } },
      { ...good, id: '66666666-6666-4666-8666-666666666666', payload: { lessonId: 'constructor', step: 3 } },
    ])
    expect(state.events).toBe(1)
    expect(Object.keys(state.lessons)).toEqual(['a'])
    expect(({} as Record<string, unknown>).step).toBeUndefined()
    expect(({} as Record<string, unknown>).done).toBeUndefined()
  })

  it('LES-03 o passo concluído fica guardado e nunca volta para trás', () => {
    const state = foldEvents([
      ev('lesson.step_done', { lessonId: 'a', step: 0 }, '2026-12-01T12:00:00.000Z'),
      ev('lesson.step_done', { lessonId: 'a', step: 2 }, '2026-12-01T12:05:00.000Z'),
      ev('lesson.step_done', { lessonId: 'a', step: 1 }, '2026-12-01T12:06:00.000Z'),
    ])
    expect(state.lessons).toEqual({ a: { step: 3, done: false } })
  })

  it('LES-05 concluir a lição marca como concluída e zera o passo', () => {
    const state = foldEvents([
      ev('lesson.step_done', { lessonId: 'a', step: 0 }, '2026-12-01T12:00:00.000Z'),
      lessonDone('a', '2026-12-01T12:05:00.000Z'),
    ])
    expect(state.lessons).toEqual({ a: { step: 0, done: true } })
    expect(state.activeDates).toEqual(['2026-12-01'])
  })

  it('PUZ-04 o quebra-cabeça fica marcado como limpo, com erro ou com ajuda', () => {
    const state = foldEvents([
      puzzle('limpo', '2026-12-01T12:00:00.000Z'),
      puzzle('erro', '2026-12-01T12:01:00.000Z', { misses: 2 }),
      puzzle('dica', '2026-12-01T12:02:00.000Z', { hintUsed: true }),
      puzzle('dica-e-erro', '2026-12-01T12:03:00.000Z', { hintUsed: true, misses: 1 }),
    ])
    expect(state.puzzles.solved).toEqual({ limpo: 'clean', erro: 'retry', dica: 'help', 'dica-e-erro': 'help' })
  })

  it('PUZ-06 o ganho entra no rating, no dia e no último resultado; repetir o quebra-cabeça não soma de novo', () => {
    const state = foldEvents([
      puzzle('p1', '2026-12-01T12:00:00.000Z'),
      puzzle('p2', '2026-12-01T13:00:00.000Z'),
      puzzle('p3', '2026-12-02T12:00:00.000Z', { misses: 1 }),
      puzzle('p1', '2026-12-03T12:00:00.000Z'),
    ])
    expect(state.puzzles.rating).toBe(624)
    expect(state.puzzles.gainByDate).toEqual({ '2026-12-01': 24 })
    expect(state.puzzles.last).toEqual({ puzzleId: 'p1', delta: 0 })
    // a repetição conta o dia mesmo sem mexer no rating
    expect(state.activeDates).toEqual(['2026-12-01', '2026-12-02', '2026-12-03'])
  })

  it('PUZ-06 o rating para no teto de 2000', () => {
    const base = emptyProgressState()
    base.puzzles.rating = 1995
    const state = foldEvents([puzzle('p1', '2026-12-01T12:00:00.000Z')], base)
    expect(state.puzzles.rating).toBe(2000)
    expect(state.puzzles.last).toEqual({ puzzleId: 'p1', delta: 5 })
    expect(state.puzzles.gainByDate).toEqual({ '2026-12-01': 5 })
  })

  it('OPN-08 a linha concluída entra nas variações vistas, uma vez, e o treino começado guarda a última variação', () => {
    const state = foldEvents([
      ev(
        'opening.training_started',
        { openingId: 'italiana', variationId: 'giuoco', chosen: false },
        '2026-12-01T12:00:00.000Z',
      ),
      ev('opening.line_completed', { openingId: 'italiana', variationId: 'giuoco' }, '2026-12-01T12:05:00.000Z'),
      ev(
        'opening.training_started',
        { openingId: 'italiana', variationId: 'dois-cavalos', chosen: true },
        '2026-12-01T12:06:00.000Z',
      ),
      ev('opening.line_completed', { openingId: 'italiana', variationId: 'giuoco' }, '2026-12-02T12:00:00.000Z'),
    ])
    expect(state.openings).toEqual({ italiana: { seen: ['giuoco'], last: 'dois-cavalos' } })
  })

  it('PLY-10 a partida terminada conta uma vez e entra no resultado certo', () => {
    const game = (n: number, result: 'win' | 'loss' | 'draw') =>
      ev(
        'game.finished',
        {
          gameId: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
          level: 3,
          color: 'white',
          result,
          reason: result === 'draw' ? 'stalemate' : 'checkmate',
          plies: 40,
        },
        `2026-12-01T12:${String(n).padStart(2, '0')}:00.000Z`,
      )
    const state = foldEvents([game(1, 'win'), game(2, 'loss'), game(3, 'draw'), game(4, 'win')])
    expect(state.games).toMatchObject({ played: 4, wins: 2, draws: 1, losses: 1 })
    expect(state.games.finished).toHaveLength(4)
  })

  it('PRG-02 com estado base, os eventos novos continuam de onde o base parou', () => {
    const first = foldEvents([lessonDone('a', '2026-12-01T12:00:00.000Z')])
    const next = foldEvents([lessonDone('b', '2026-12-02T12:00:00.000Z')], first)
    expect(next.activeDates).toEqual(['2026-12-01', '2026-12-02'])
    expect(next.lessons).toEqual({ a: { step: 0, done: true }, b: { step: 0, done: true } })
    expect(next.events).toBe(2)
    // o base não é alterado
    expect(first.activeDates).toEqual(['2026-12-01'])
  })
})

describe('sequência de dias', () => {
  it('PRG-02 a primeira atividade do dia aumenta a sequência em 1, uma vez por dia', () => {
    expect(streakOn([], '2026-12-20')).toEqual({ current: 0, best: 0, activeToday: false })
    expect(streakOn(['2026-12-20'], '2026-12-20')).toEqual({ current: 1, best: 1, activeToday: true })
    // segunda atividade no mesmo dia: os dias ativos são um conjunto
    expect(streakOn(['2026-12-20', '2026-12-20'], '2026-12-20').current).toBe(1)
    expect(streakOn(['2026-12-19', '2026-12-20'], '2026-12-20')).toEqual({ current: 2, best: 2, activeToday: true })
  })

  it('PRG-02 no dia seguinte, antes da primeira atividade, a sequência de ontem continua valendo', () => {
    expect(streakOn(['2026-12-18', '2026-12-19'], '2026-12-20')).toEqual({ current: 2, best: 2, activeToday: false })
  })

  it('PRG-03 um dia inteiro sem atividade zera a sequência na próxima abertura', () => {
    const active = ['2026-12-17', '2026-12-18', '2026-12-19']
    expect(streakOn(active, '2026-12-20').current).toBe(3)
    expect(streakOn(active, '2026-12-21')).toEqual({ current: 0, best: 3, activeToday: false })
    expect(streakOn(active, '2027-01-15').current).toBe(0)
  })

  it('PRG-03 depois de zerar, a próxima atividade recomeça em 1 e o recorde fica', () => {
    const active = ['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-22']
    expect(streakOn(active, '2026-12-22')).toEqual({ current: 1, best: 3, activeToday: true })
  })

  it('PRG-03 a sequência atravessa a virada de mês e de ano', () => {
    expect(streakOn(['2026-12-30', '2026-12-31', '2027-01-01'], '2027-01-01').current).toBe(3)
    expect(streakOn(['2028-02-28', '2028-02-29', '2028-03-01'], '2028-03-01').current).toBe(3)
  })

  it('PRG-03 uma data adiantada pelo relógio do aparelho não quebra a sequência', () => {
    // o aparelho gravou uma atividade "amanhã"; hoje a sequência segue contando até ela
    const active = ['2026-12-19', '2026-12-20', '2026-12-21']
    expect(streakOn(active, '2026-12-20')).toEqual({ current: 3, best: 3, activeToday: true })
  })

  it('PRG-02 os dias de quem viaja contam pelo dia local de cada atividade', () => {
    // 20/12 em São Paulo e, 10 horas depois, já 21/12 em Tóquio: dois dias seguidos
    const state = foldEvents([
      lessonDone('a', '2026-12-20T15:00:00.000Z', SP),
      lessonDone('b', '2026-12-21T01:00:00.000Z', 'Asia/Tokyo'),
    ])
    expect(state.activeDates).toEqual(['2026-12-20', '2026-12-21'])
    expect(streakOn(state.activeDates, '2026-12-21').current).toBe(2)
  })

  it('PRG-02 a semana vai de segunda a domingo e marca o dia de hoje', () => {
    // 20/12/2026 é domingo
    const week = weekOf(['2026-12-14', '2026-12-16', '2026-12-20', '2026-12-13'], '2026-12-20')
    expect(week.map((day) => day.date)).toEqual([
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
    ])
    expect(week.map((day) => day.active)).toEqual([true, false, true, false, false, false, true])
    expect(week.map((day) => day.today)).toEqual([false, false, false, false, false, false, true])
    expect(weekOf([], '2026-12-21')[0]).toEqual({ date: '2026-12-21', active: false, today: true })
  })

  it('PRG-02 o calendário tem 35 dias, do mais antigo até hoje', () => {
    const calendar = calendarOf(['2026-12-20', '2026-11-16', '2026-11-15'], '2026-12-20')
    expect(calendar).toHaveLength(35)
    expect(calendar[0]).toEqual({ date: '2026-11-16', active: true })
    expect(calendar[34]).toEqual({ date: '2026-12-20', active: true })
    expect(calendar.filter((day) => day.active)).toHaveLength(2)
  })
})

describe('buildSnapshot: o que a tela lê', () => {
  const input = { today: '2026-12-20', trail: TRAIL, openings: [] }

  it('LES-05 concluir a lição desbloqueia a próxima e conta uma atividade no dia', () => {
    const before = buildSnapshot(emptyProgressState(), input)
    expect(before.lessons.items).toEqual({
      a: { state: 'available', step: 0, requires: null },
      b: { state: 'locked', step: 0, requires: 'a' },
      c: { state: 'locked', step: 0, requires: 'b' },
    })
    expect(before.lessons).toMatchObject({ done: 0, total: 3, next: 'a' })
    expect(before.streak).toEqual({ current: 0, best: 0, activeToday: false })

    const after = buildSnapshot(foldEvents([lessonDone('a', '2026-12-20T15:00:00.000Z')]), input)
    expect(after.lessons.items).toEqual({
      a: { state: 'done', step: 0, requires: null },
      b: { state: 'available', step: 0, requires: null },
      c: { state: 'locked', step: 0, requires: 'b' },
    })
    expect(after.lessons).toMatchObject({ done: 1, total: 3, next: 'b' })
    expect(after.streak).toEqual({ current: 1, best: 1, activeToday: true })
    expect(after.week.find((day) => day.today)).toEqual({ date: '2026-12-20', active: true, today: true })
  })

  it('LES-05 com tudo concluído não há próxima lição e cada nível fica completo', () => {
    const state = foldEvents([
      lessonDone('a', '2026-12-18T15:00:00.000Z'),
      lessonDone('b', '2026-12-19T15:00:00.000Z'),
      lessonDone('c', '2026-12-20T15:00:00.000Z'),
    ])
    const snapshot = buildSnapshot(state, input)
    expect(snapshot.lessons.next).toBeNull()
    expect(snapshot.lessons.levels).toEqual([
      { id: 'iniciante', done: 2, total: 2, complete: true },
      { id: 'intermediario', done: 1, total: 1, complete: true },
    ])
    expect(snapshot.streak.current).toBe(3)
  })

  it('LES-05 lição que saiu da trilha não entra na contagem', () => {
    const state = foldEvents([
      lessonDone('a', '2026-12-20T15:00:00.000Z'),
      lessonDone('antiga', '2026-12-20T16:00:00.000Z'),
    ])
    const snapshot = buildSnapshot(state, input)
    expect(snapshot.lessons.done).toBe(1)
    expect(snapshot.lessons.items.antiga).toBeUndefined()
  })

  it('LES-03 o snapshot leva o passo em que a lição parou', () => {
    const state = foldEvents([ev('lesson.step_done', { lessonId: 'a', step: 1 }, '2026-12-20T15:00:00.000Z')])
    expect(buildSnapshot(state, input).lessons.items.a).toEqual({ state: 'available', step: 2, requires: null })
  })

  it('PRG-03 o mesmo estado, aberto dois dias depois, mostra a sequência zerada', () => {
    const state = foldEvents([lessonDone('a', '2026-12-20T15:00:00.000Z')])
    expect(buildSnapshot(state, { ...input, today: '2026-12-20' }).streak.current).toBe(1)
    expect(buildSnapshot(state, { ...input, today: '2026-12-21' }).streak.current).toBe(1)
    expect(buildSnapshot(state, { ...input, today: '2026-12-22' }).streak).toEqual({
      current: 0,
      best: 1,
      activeToday: false,
    })
  })

  it('PRG-02 sem conteúdo carregado o snapshot ainda traz a sequência e os contadores zerados', () => {
    const state = foldEvents([lessonDone('a', '2026-12-20T15:00:00.000Z')])
    const snapshot = buildSnapshot(state, { today: '2026-12-20', trail: EMPTY_TRAIL, openings: [] })
    expect(snapshot.streak.current).toBe(1)
    expect(snapshot.lessons).toEqual({ done: 0, total: 0, next: null, levels: [], items: {} })
    expect(snapshot.openings).toEqual({ seen: 0, total: 0, items: {} })
    expect(snapshot.calendar).toHaveLength(35)
    expect(snapshot.week).toHaveLength(7)
  })

  it('PUZ-06 o snapshot traz o rating, o ganho da semana e o nível', () => {
    const state = foldEvents([
      puzzle('p0', '2026-12-10T12:00:00.000Z'),
      puzzle('p1', '2026-12-15T12:00:00.000Z'),
      puzzle('p2', '2026-12-20T12:00:00.000Z'),
    ])
    const snapshot = buildSnapshot(state, input)
    // a semana de 20/12 (domingo) começa em 14/12: o ganho de 10/12 fica fora
    expect(snapshot.puzzles).toEqual({
      rating: 636,
      solved: 3,
      weekGain: 24,
      last: { puzzleId: 'p2', delta: 12 },
      solvedIds: ['p0', 'p1', 'p2'],
    })
    expect(snapshot.level).toBe(1)
  })

  it('OPN-01 conta as variações vistas que ainda existem no conteúdo, do total atual', () => {
    const state = foldEvents([
      ev('opening.line_completed', { openingId: 'italiana', variationId: 'giuoco' }, '2026-12-20T12:00:00.000Z'),
      ev('opening.line_completed', { openingId: 'italiana', variationId: 'removida' }, '2026-12-20T12:01:00.000Z'),
      ev(
        'opening.training_started',
        { openingId: 'italiana', variationId: 'hungara', chosen: false },
        '2026-12-20T12:02:00.000Z',
      ),
      ev('opening.line_completed', { openingId: 'sumida', variationId: 'x' }, '2026-12-20T12:03:00.000Z'),
    ])
    const snapshot = buildSnapshot(state, {
      today: '2026-12-20',
      trail: TRAIL,
      openings: [
        { id: 'italiana', variations: [{ id: 'giuoco' }, { id: 'dois-cavalos' }, { id: 'hungara' }] },
        { id: 'espanhola', variations: [{ id: 'berlim' }, { id: 'aberta' }] },
      ],
    })
    expect(snapshot.openings).toEqual({
      seen: 1,
      total: 5,
      items: {
        italiana: { seen: ['giuoco'], total: 3, last: 'hungara' },
        espanhola: { seen: [], total: 2, last: null },
      },
    })
  })
})

describe('nível e comemorações', () => {
  it('MAS-06 o nível sobe um a cada 200 pontos a partir de 600, de 1 a 8', () => {
    expect(levelOf(600)).toBe(1)
    expect(levelOf(799)).toBe(1)
    expect(levelOf(800)).toBe(2)
    expect(levelOf(1000)).toBe(3)
    expect(levelOf(1999)).toBe(7)
    expect(levelOf(2000)).toBe(8)
    expect(levelOf(2600)).toBe(8)
    expect(levelOf(100)).toBe(1)
  })

  it('MAS-06 comemora quando a pessoa sobe de nível', () => {
    const input = { today: '2026-12-20', trail: TRAIL, openings: [] }
    const low = emptyProgressState()
    low.puzzles.rating = 795
    const high = emptyProgressState()
    high.puzzles.rating = 807
    expect(celebrations(buildSnapshot(low, input), buildSnapshot(high, input))).toEqual([
      { kind: 'level_up', level: 2 },
    ])
    expect(celebrations(buildSnapshot(high, input), buildSnapshot(high, input))).toEqual([])
  })

  it('MAS-06 comemora quando um nível da trilha passa a estar completo, e só nessa hora', () => {
    const input = { today: '2026-12-20', trail: TRAIL, openings: [] }
    const one = foldEvents([lessonDone('a', '2026-12-19T15:00:00.000Z')])
    const two = foldEvents([lessonDone('b', '2026-12-20T15:00:00.000Z')], one)
    const empty = buildSnapshot(emptyProgressState(), input)
    expect(celebrations(empty, buildSnapshot(one, input))).toEqual([])
    expect(celebrations(buildSnapshot(one, input), buildSnapshot(two, input))).toEqual([
      { kind: 'trail_level_done', levelId: 'iniciante' },
    ])
    expect(celebrations(buildSnapshot(two, input), buildSnapshot(two, input))).toEqual([])
  })
})
