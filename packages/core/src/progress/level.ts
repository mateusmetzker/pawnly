import { INITIAL_PUZZLE_RATING } from '../contract/progress'

export const MIN_LEVEL = 1
export const MAX_LEVEL = 8
/** Pontos de rating por nível (DA-02). */
export const LEVEL_STEP = 200

/** O nível da pessoa, de 1 a 8: um a cada 200 pontos de rating a partir de 600. */
export function levelOf(rating: number): number {
  const level = 1 + Math.floor((rating - INITIAL_PUZZLE_RATING) / LEVEL_STEP)
  return Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, level))
}
