/**
 * As regras de voltar no dia seguinte: revisão dos erros, lance do dia e as fases do Pip. Todas
 * saem do log de eventos e da data do aparelho, então valem sem rede.
 */
import type { LocalDate } from '../contract/primitives'
import { REVIEW_KEPT, type ReviewItem } from '../contract/progress'
import PUZZLES from './daily-puzzles.json'
import { daysBetween } from './dates'

/** Dias até a revisão: depois de errar e depois do primeiro acerto. */
export const REVIEW_DAYS = [2, 7] as const

export function capReview(review: Record<string, ReviewItem>): void {
  const keys = Object.keys(review)
  if (keys.length <= REVIEW_KEPT) return
  keys.sort((a, b) => (review[a] as ReviewItem).due.localeCompare((review[b] as ReviewItem).due) || a.localeCompare(b))
  for (const key of keys.slice(0, keys.length - REVIEW_KEPT)) delete review[key]
}

/** Lições concluídas para o Pip chegar a cada fase: peão, cachecol, óculos, chapéu, capa e dama. */
export const PIP_STAGES = [
  { id: 'peao', lessons: 0 },
  { id: 'cachecol', lessons: 3 },
  { id: 'oculos', lessons: 6 },
  { id: 'chapeu', lessons: 12 },
  { id: 'capa', lessons: 24 },
  { id: 'dama', lessons: 36 },
] as const

export function pipStage(lessonsDone: number): number {
  return PIP_STAGES.findLastIndex((stage) => lessonsDone >= stage.lessons)
}

/** O lance do dia é o mesmo para todo aparelho na mesma data: gira a lista, um por dia. */
export function dailyIndex(today: LocalDate, size: number): number {
  const days = daysBetween('2026-01-01', today)
  return ((days % size) + size) % size
}

export interface DailyPuzzle {
  id: string
  fen: string
  /** Um dos lances que dão mate; qualquer outro mate também vale. */
  solution: string
}

/** Mates em 1 da base do Lichess (CC0), dentro do app: o lance do dia funciona sem rede. */
export const DAILY_PUZZLES: readonly DailyPuzzle[] = PUZZLES

export function dailyPuzzle(today: LocalDate): DailyPuzzle {
  return DAILY_PUZZLES[dailyIndex(today, DAILY_PUZZLES.length)] as DailyPuzzle
}
