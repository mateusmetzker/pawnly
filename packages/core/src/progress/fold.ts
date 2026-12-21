import { DAY_COUNTING_KINDS, type PawnlyEvent, PawnlyEventSchema, reviewKey } from '../contract/events'
import {
  emptyProgressState,
  FINISHED_GAMES_KEPT,
  MAX_PUZZLE_RATING,
  type ProgressState,
  type PuzzleOutcome,
} from '../contract/progress'
import { ratingDelta } from '../puzzles/rating'
import { capReview, REVIEW_DAYS } from './clube'
import { addDays } from './dates'

function clone(state: ProgressState): ProgressState {
  // O estado é dado puro (schema zod): a ida e volta por JSON é uma cópia fiel.
  return JSON.parse(JSON.stringify(state)) as ProgressState
}

/** Lê só o que o registro tem de seu: uma chave como `constructor` nunca acha nada herdado. */
function own<T>(record: Record<string, T>, key: string): T | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined
}

function apply(state: ProgressState, event: PawnlyEvent): void {
  state.events++
  if (DAY_COUNTING_KINDS.has(event.kind) && !state.activeDates.includes(event.localDate)) {
    state.activeDates.push(event.localDate)
  }

  switch (event.kind) {
    case 'lesson.step_done': {
      const lesson = own(state.lessons, event.payload.lessonId) ?? { step: 0, done: false }
      lesson.step = Math.max(lesson.step, event.payload.step + 1)
      state.lessons[event.payload.lessonId] = lesson
      break
    }
    case 'lesson.completed': {
      state.lessons[event.payload.lessonId] = { step: 0, done: true }
      break
    }
    case 'puzzle.solved': {
      const { puzzleId, puzzleRating, misses, hintUsed } = event.payload
      const puzzles = state.puzzles
      if (own(puzzles.solved, puzzleId) !== undefined) {
        // Repetição: conta o dia e não mexe no rating.
        puzzles.last = { puzzleId, delta: 0 }
        break
      }
      const outcome: PuzzleOutcome = hintUsed ? 'help' : misses > 0 ? 'retry' : 'clean'
      const next = Math.min(MAX_PUZZLE_RATING, puzzles.rating + ratingDelta(puzzles.rating, puzzleRating, outcome))
      const delta = next - puzzles.rating
      puzzles.rating = next
      puzzles.solved[puzzleId] = outcome
      if (delta > 0) puzzles.gainByDate[event.localDate] = (own(puzzles.gainByDate, event.localDate) ?? 0) + delta
      puzzles.last = { puzzleId, delta }
      break
    }
    case 'opening.training_started': {
      const opening = own(state.openings, event.payload.openingId) ?? { seen: [], last: null }
      opening.last = event.payload.variationId
      state.openings[event.payload.openingId] = opening
      break
    }
    case 'opening.line_completed': {
      const opening = own(state.openings, event.payload.openingId) ?? { seen: [], last: null }
      if (!opening.seen.includes(event.payload.variationId)) opening.seen.push(event.payload.variationId)
      state.openings[event.payload.openingId] = opening
      break
    }
    case 'mistake.made': {
      const { source, refId, step, fen, expected } = event.payload
      state.review[reviewKey(source, refId, step)] = {
        source,
        refId,
        fen,
        expected,
        box: 0,
        due: addDays(event.localDate, REVIEW_DAYS[0]),
      }
      capReview(state.review)
      break
    }
    case 'review.solved': {
      const item = own(state.review, event.payload.key)
      if (!item) break
      // Dois acertos de primeira, com uma semana entre eles, tiram a posição da revisão.
      if (event.payload.clean && item.box === 1) delete state.review[event.payload.key]
      else {
        item.box = event.payload.clean ? 1 : 0
        item.due = addDays(event.localDate, REVIEW_DAYS[item.box] as number)
      }
      break
    }
    case 'daily.solved': {
      state.daily.last = event.localDate
      break
    }
    case 'roadmap.goal_marked': {
      const { goalId, done } = event.payload
      const goals = state.roadmap.goals.filter((id) => id !== goalId)
      if (done) goals.push(goalId)
      state.roadmap.goals = goals.sort()
      break
    }
    case 'roadmap.rating_set': {
      state.roadmap.rating = event.payload.rating === 0 ? null : event.payload.rating
      break
    }
    case 'game.finished': {
      const games = state.games
      if (games.finished.includes(event.payload.gameId)) break
      games.played++
      if (event.payload.result === 'win') games.wins++
      else if (event.payload.result === 'draw') games.draws++
      else games.losses++
      games.finished.push(event.payload.gameId)
      if (games.finished.length > FINISHED_GAMES_KEPT)
        games.finished.splice(0, games.finished.length - FINISHED_GAMES_KEPT)
      break
    }
  }
}

/**
 * Deriva o estado do log de eventos (T-02). Regras:
 *
 * 1. A ordem é `occurredAt` e depois `id`; a ordem de chegada não importa.
 *    Evento com `id` repetido entra uma vez. `kind` desconhecido ou evento
 *    fora do schema é pulado.
 * 2. Todo evento que conta o dia põe o seu `localDate` em `activeDates`, que é
 *    um conjunto: a segunda atividade do mesmo dia não muda nada (PRG-02).
 *
 * Com `base`, os eventos continuam a partir dele: é assim que a conta soma os
 * eventos ainda não enviados ao último estado que o servidor devolveu.
 */
export function foldEvents(events: readonly unknown[], base?: ProgressState): ProgressState {
  const state = base ? clone(base) : emptyProgressState()
  const seen = new Set<string>()
  const valid: PawnlyEvent[] = []
  for (const raw of events) {
    const parsed = PawnlyEventSchema.safeParse(raw)
    if (!parsed.success || seen.has(parsed.data.id)) continue
    seen.add(parsed.data.id)
    valid.push(parsed.data)
  }
  valid.sort((a, b) =>
    a.occurredAt === b.occurredAt ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : a.occurredAt < b.occurredAt ? -1 : 1,
  )
  for (const event of valid) apply(state, event)
  state.activeDates.sort()
  return state
}
