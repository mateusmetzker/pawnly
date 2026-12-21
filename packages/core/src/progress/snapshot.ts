import type { LocalDate } from '../contract/primitives'
import type { ProgressState } from '../contract/progress'
import type { Snapshot } from '../contract/snapshot'
import { lessonStates, type TrailShape } from '../lessons/states'
import { levelOf } from './level'
import { calendarOf, streakOn, weekOf } from './streak'

export interface OpeningShape {
  id: string
  variations: readonly { id: string }[]
}

/** O conteúdo que o snapshot precisa: a ordem da trilha e as variações de cada abertura. */
export interface SnapshotInput {
  today: LocalDate
  trail: TrailShape
  openings: readonly OpeningShape[]
}

export const EMPTY_TRAIL: TrailShape = { levels: [] }

/** Quantos ids resolvidos o snapshot leva; o cliente manda os mais recentes como `exclude`. */
const SOLVED_IDS_KEPT = 200

/**
 * Monta o que as telas leem, a partir do estado, de "hoje" e do conteúdo
 * atual. Só ids que existem no conteúdo atual entram nas contagens.
 */
export function buildSnapshot(state: ProgressState, input: SnapshotInput): Snapshot {
  const { today, trail, openings } = input
  const week = weekOf(state.activeDates, today)

  const items = lessonStates(trail, state.lessons)
  const levels = trail.levels.map((level) => {
    const done = level.lessons.filter((lesson) => items[lesson.id]?.state === 'done').length
    const total = level.lessons.length
    return { id: level.id, done, total, complete: total > 0 && done === total }
  })
  const order = trail.levels.flatMap((level) => level.lessons.map((lesson) => lesson.id))

  const openingItems: Snapshot['openings']['items'] = {}
  let openingsSeen = 0
  let openingsTotal = 0
  for (const opening of openings) {
    const progress = Object.hasOwn(state.openings, opening.id) ? state.openings[opening.id] : undefined
    const ids = new Set(opening.variations.map((variation) => variation.id))
    const seen = (progress?.seen ?? []).filter((id) => ids.has(id))
    const last = progress?.last != null && ids.has(progress.last) ? progress.last : null
    openingItems[opening.id] = { seen, total: ids.size, last }
    openingsSeen += seen.length
    openingsTotal += ids.size
  }

  const solvedIds = Object.keys(state.puzzles.solved)

  return {
    schema: 1,
    today,
    streak: streakOn(state.activeDates, today),
    week,
    calendar: calendarOf(state.activeDates, today),
    level: levelOf(state.puzzles.rating),
    lessons: {
      done: levels.reduce((sum, level) => sum + level.done, 0),
      total: order.length,
      next: order.find((id) => items[id]?.state === 'available') ?? null,
      levels,
      items,
    },
    puzzles: {
      rating: state.puzzles.rating,
      solved: solvedIds.length,
      weekGain: week.reduce((sum, day) => sum + (state.puzzles.gainByDate[day.date] ?? 0), 0),
      last: state.puzzles.last,
      solvedIds: solvedIds.slice(-SOLVED_IDS_KEPT),
    },
    openings: { seen: openingsSeen, total: openingsTotal, items: openingItems },
    review: Object.entries(state.review)
      .map(([key, item]) => ({ key, ...item }))
      .sort((a, b) => a.due.localeCompare(b.due) || a.key.localeCompare(b.key)),
    daily: { done: state.daily.last === today },
    roadmap: state.roadmap,
    games: {
      played: state.games.played,
      wins: state.games.wins,
      draws: state.games.draws,
      losses: state.games.losses,
    },
  }
}
