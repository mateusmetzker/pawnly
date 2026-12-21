import { describe, expect, it } from 'vitest'
import { RoadmapSchema } from '../contract/content'
import { DAY_COUNTING_KINDS, type PawnlyEvent, validateEvent } from '../contract/events'
import { ProgressStateSchema } from '../contract/progress'
import { foldEvents } from './fold'
import { roadmapProgress } from './roadmap'
import CASES from './roadmap-cases.json'
import { buildSnapshot, EMPTY_TRAIL } from './snapshot'

let n = 0
const at = (kind: string, payload: unknown) => {
  n++
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    kind,
    payload,
    occurredAt: `2026-03-01T12:00:${String(n).padStart(2, '0')}.000Z`,
    localDate: '2026-03-01',
    tz: 'UTC',
  } as PawnlyEvent
}
const snapshotOf = (events: PawnlyEvent[]) =>
  buildSnapshot(foldEvents(events), { today: '2026-03-01', trail: EMPTY_TRAIL, openings: [] })

describe('roteiro até Grande Mestre', () => {
  it.each(CASES.cases)('RGM-04 RGM-05 $name', (item) => {
    const base = snapshotOf([])
    const progress = roadmapProgress(RoadmapSchema.parse(CASES.roadmap), {
      ...base,
      lessons: { ...base.lessons, done: item.lessons },
      games: { ...base.games, wins: item.wins },
      roadmap: { goals: item.marked, rating: item.rating },
    })
    expect(progress.current).toBe(item.current)
    expect(progress.phases.map((phase) => phase.done)).toEqual(item.done)
  })

  it('RGM-06 marcar, desmarcar e informar rating saem do log e não contam o dia', () => {
    const events = [
      at('roadmap.goal_marked', { goalId: 'p1-mate-dama', done: true }),
      at('roadmap.goal_marked', { goalId: 'p1-pecas', done: true }),
      at('roadmap.goal_marked', { goalId: 'p1-pecas', done: false }),
      at('roadmap.rating_set', { rating: 1500 }),
    ]
    for (const event of events) expect(validateEvent(event).ok).toBe(true)
    const state = foldEvents([...events].reverse())
    expect(state.roadmap).toEqual({ goals: ['p1-mate-dama'], rating: 1500 })
    expect(state.activeDates).toEqual([])
    expect(DAY_COUNTING_KINDS.has('roadmap.goal_marked')).toBe(false)
    expect(snapshotOf([...events, at('roadmap.rating_set', { rating: 0 })]).roadmap.rating).toBeNull()
  })

  it('RGM-06 um estado guardado antes do roteiro continua valendo', () => {
    const { roadmap: _, ...old } = foldEvents([])
    expect(ProgressStateSchema.parse(old).roadmap).toEqual({ goals: [], rating: null })
  })
})
