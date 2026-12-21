import { type Position, tryUci } from '../chess/position'

/**
 * Julga o lance de um quebra-cabeça (PUZ-02, PUZ-03): certo se for o esperado
 * ou se der xeque-mate. A segunda parte é a regra do Lichess para mates com
 * mais de uma solução: qualquer lance que dê mate vale. Lance ilegal é errado.
 */
export function judgePuzzleMove(pos: Position, uci: string, expected: string): 'correct' | 'wrong' {
  const played = tryUci(pos, uci)
  if (!played.ok) return 'wrong'
  return uci === expected || played.move.mate ? 'correct' : 'wrong'
}

/** Tempo entre o lance certo e a resposta do adversário, em ms. PUZ-02 pede até 700. */
export const OPPONENT_REPLY_MS = 450
