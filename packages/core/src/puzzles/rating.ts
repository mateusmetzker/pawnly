import type { PuzzleOutcome } from '../contract/progress'

/** Peso do Elo dos quebra-cabeças (DA-01). */
export const RATING_K = 24

/**
 * Quanto o rating sobe ao resolver um quebra-cabeça (PUZ-06, DA-01).
 *
 * Acerto limpo ganha `max(1, round(24 * (1 - E)))`, com
 * `E = 1 / (1 + 10^((puzzleRating - player) / 400))`: +12 com rating igual,
 * mais contra um quebra-cabeça mais difícil, menos contra um mais fácil. Com
 * erro ou com dica ganha 0. O rating nunca cai.
 */
export function ratingDelta(player: number, puzzleRating: number, outcome: PuzzleOutcome): number {
  if (outcome !== 'clean') return 0
  const expected = 1 / (1 + 10 ** ((puzzleRating - player) / 400))
  return Math.max(1, Math.round(RATING_K * (1 - expected)))
}
