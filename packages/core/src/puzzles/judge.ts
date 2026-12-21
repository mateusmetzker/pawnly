import type { Position } from '../chess/position'

/**
 * Julga o lance de um quebra-cabeça: certo se for o esperado ou se der
 * xeque-mate (PUZ-02, PUZ-03).
 *
 * STUB do S1: devolve `wrong`. O S3 entrega a regra.
 */
export function judgePuzzleMove(_pos: Position, _uci: string, _expected: string): 'correct' | 'wrong' {
  return 'wrong'
}
