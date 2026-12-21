import type { Position } from '../chess/position'
import type { Color } from '../contract/primitives'

export type OutcomeReason = 'checkmate' | 'stalemate' | 'threefold' | 'fifty_moves' | 'insufficient_material'

export type Outcome = { over: false } | { over: true; winner: Color | null; reason: OutcomeReason }

/**
 * Diz se a posição encerra a partida e por quê (PLY-04).
 *
 * STUB do S1: devolve `{ over: false }`. O S5 entrega a regra com as funções
 * de `chess/position` (`isCheckmate`, `isStalemate`, `isThreefold`,
 * `isFiftyMoves`, `isInsufficientMaterial`).
 */
export function outcome(_pos: Position): Outcome {
  return { over: false }
}
