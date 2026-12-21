import type { PuzzleOutcome } from '../contract/progress'

/**
 * Quanto o rating sobe ao resolver um quebra-cabeça (PUZ-06, DA-01).
 *
 * STUB do S1: devolve 0, o valor neutro, para o fold funcionar. O S3 entrega
 * a regra do design: acerto limpo ganha `max(1, round(24 * (1 - E)))`, com
 * `E = 1 / (1 + 10^((puzzleRating - player) / 400))`; com erro ou dica ganha
 * 0; o rating nunca cai.
 */
export function ratingDelta(_player: number, _puzzleRating: number, _outcome: PuzzleOutcome): number {
  return 0
}
