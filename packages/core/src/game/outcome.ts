import {
  isCheckmate,
  isFiftyMoves,
  isInsufficientMaterial,
  isStalemate,
  isThreefold,
  type Position,
  turnOf,
} from '../chess/position'
import type { Color } from '../contract/primitives'

export type OutcomeReason = 'checkmate' | 'stalemate' | 'threefold' | 'fifty_moves' | 'insufficient_material'

export type Outcome = { over: false } | { over: true; winner: Color | null; reason: OutcomeReason }

/**
 * Diz se a posição encerra a partida e por quê (PLY-04). O xeque-mate vale
 * antes de qualquer empate: quem deu mate no lance 50 venceu. A tripla
 * repetição depende da sequência de lances que a posição guarda em `seen`.
 */
export function outcome(pos: Position): Outcome {
  if (isCheckmate(pos)) {
    // Levou mate quem está na vez: venceu o outro lado.
    return { over: true, winner: turnOf(pos) === 'white' ? 'black' : 'white', reason: 'checkmate' }
  }
  if (isStalemate(pos)) return { over: true, winner: null, reason: 'stalemate' }
  if (isInsufficientMaterial(pos)) return { over: true, winner: null, reason: 'insufficient_material' }
  if (isThreefold(pos)) return { over: true, winner: null, reason: 'threefold' }
  if (isFiftyMoves(pos)) return { over: true, winner: null, reason: 'fifty_moves' }
  return { over: false }
}
