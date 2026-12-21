import { describe, expect, it } from 'vitest'
import { isCheckmate, positionFromFen, tryUci } from '../chess/position'
import type { PawnlyEvent } from '../contract/events'
import { emptyProgressState, ProgressStateSchema } from '../contract/progress'
import { DAILY_PUZZLES, dailyIndex, PIP_STAGES, pipStage } from './clube'
import { foldEvents } from './fold'
import { buildSnapshot, EMPTY_TRAIL } from './snapshot'

let n = 0
const on = (date: string, kind: string, payload: unknown) =>
  ({
    id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
    kind,
    payload,
    occurredAt: `${date}T12:00:00.000Z`,
    localDate: date,
    tz: 'UTC',
  }) as PawnlyEvent

const mistake = {
  source: 'lesson',
  refId: 'o-peao',
  step: 1,
  fen: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1',
  expected: ['e2e4'],
}
const KEY = 'lesson/o-peao/1'
const solved = (date: string, clean: boolean) => on(date, 'review.solved', { key: KEY, clean })

describe('CLB-09 revisão dos erros', () => {
  it('CLB-09 o erro volta dois dias depois', () => {
    const state = foldEvents([on('2026-03-01', 'mistake.made', mistake)])
    expect(state.review[KEY]).toMatchObject({ box: 0, due: '2026-03-03' })
    expect(state.activeDates).toEqual([])
  })

  it('CLB-09 acertar de primeira adia uma semana, e o segundo acerto tira da revisão', () => {
    const first = [on('2026-03-01', 'mistake.made', mistake), solved('2026-03-03', true)]
    expect(foldEvents(first).review[KEY]).toMatchObject({ box: 1, due: '2026-03-10' })
    expect(foldEvents([...first, solved('2026-03-10', true)]).review).toEqual({})
    expect(foldEvents([...first, solved('2026-03-10', false)]).review[KEY]).toMatchObject({ box: 0, due: '2026-03-12' })
  })

  it('CLB-09 ficam no máximo 50 posições abertas', () => {
    const many = Array.from({ length: 60 }, (_, i) => on('2026-03-01', 'mistake.made', { ...mistake, step: i }))
    expect(Object.keys(foldEvents(many).review)).toHaveLength(50)
  })
})

describe('CLB-08 lance do dia', () => {
  it('CLB-08 resolver marca o dia como ativo e o lance como feito só naquele dia', () => {
    const state = foldEvents([on('2026-03-01', 'daily.solved', { puzzleId: 'abc12', seconds: 9 })])
    const snap = (today: string) => buildSnapshot(state, { today, trail: EMPTY_TRAIL, openings: [] })
    expect(state.activeDates).toEqual(['2026-03-01'])
    expect(snap('2026-03-01').daily).toEqual({ done: true })
    expect(snap('2026-03-02').daily).toEqual({ done: false })
  })

  it('CLB-08 a escolha é a mesma para a mesma data e anda um por dia', () => {
    expect(dailyIndex('2026-01-01', 7)).toBe(0)
    expect(dailyIndex('2026-01-02', 7)).toBe(1)
    expect(dailyIndex('2026-01-08', 7)).toBe(0)
    expect(dailyIndex('2025-12-31', 7)).toBe(6)
  })
})

it('CLB-07 o Pip muda de fase a cada marco de lições', () => {
  expect([0, 2, 3, 6, 12, 24, 35, 36].map(pipStage)).toEqual([0, 0, 1, 2, 3, 4, 4, 5])
  expect(PIP_STAGES).toHaveLength(6)
})

it('CLB-09 estado guardado antes da revisão continua válido', () => {
  const { review, daily, ...old } = emptyProgressState()
  expect(ProgressStateSchema.parse(old)).toMatchObject({ review: {}, daily: { last: null } })
})

it('CLB-08 todo lance do dia é um mate em 1 de verdade', () => {
  expect(DAILY_PUZZLES.length).toBeGreaterThan(30)
  for (const puzzle of DAILY_PUZZLES) {
    const opened = positionFromFen(puzzle.fen)
    const played = opened.ok ? tryUci(opened.pos, puzzle.solution) : null
    expect(played?.ok && isCheckmate(played.pos), puzzle.id).toBe(true)
  }
})
