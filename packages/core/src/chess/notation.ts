import texts from '../i18n/pt-BR.json' with { type: 'json' }
import type { Move, PieceType } from './position'

/** Letras das peças em PT-BR: Cavalo, Bispo, Torre, Dama, Rei. O peão não tem letra. */
export const PIECE_LETTER_PT: Readonly<Record<Exclude<PieceType, 'p'>, string>> = texts.pieceLetter

const EN_TO_PT: Readonly<Record<string, string>> = { N: 'C', B: 'B', R: 'T', Q: 'D', K: 'R' }

/**
 * Troca as letras inglesas de um lance em notação algébrica pelas de PT-BR:
 * `Nf3` vira `Cf3`, `Rxe1+` vira `Txe1+`, `e8=Q#` vira `e8=D#`. Roque e lance
 * de peão ficam iguais.
 */
export function sanPtBr(san: string): string {
  if (san.startsWith('O-O')) return san
  return san.replace(/[NBRQK]/g, (letter) => EN_TO_PT[letter] as string)
}

/** A lista de lances de uma partida em PT-BR, com o número de cada lance: `1. e4 e5 2. Cf3`. */
export function moveListPtBr(moves: readonly Pick<Move, 'san'>[]): string {
  const parts: string[] = []
  moves.forEach((move, index) => {
    if (index % 2 === 0) parts.push(`${index / 2 + 1}.`)
    parts.push(sanPtBr(move.san))
  })
  return parts.join(' ')
}
