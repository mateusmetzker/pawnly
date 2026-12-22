/** Qual som um lance faz, lido só do que o tabuleiro desenha: as peças antes, depois e o lance. */
import type { Sound } from '../../lib/sound'
import type { Piece, Square } from './fen'

type Pieces = ReadonlyMap<Square, Piece>

const fileOf = (sq: Square) => sq.charCodeAt(0) - 97
const rankOf = (sq: Square) => Number(sq[1]) - 1
const squareOf = (file: number, rank: number) => `${String.fromCharCode(97 + file)}${rank + 1}` as Square

const ORTHOGONAL = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const
const DIAGONAL = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const
const KNIGHT = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
] as const

/** A casa `at` está atacada pelas peças da cor `by`. */
function attacked(pieces: Pieces, at: Square, by: Piece['color']): boolean {
  const piece = (df: number, dr: number, types: string) => {
    const file = fileOf(at) + df
    const rank = rankOf(at) + dr
    if (file < 0 || file > 7 || rank < 0 || rank > 7) return false
    const found = pieces.get(squareOf(file, rank))
    return found !== undefined && found.color === by && types.includes(found.type)
  }
  const slides = (directions: readonly (readonly [number, number])[], types: string) =>
    directions.some(([df, dr]) => {
      for (let step = 1; step < 8; step++) {
        const file = fileOf(at) + df * step
        const rank = rankOf(at) + dr * step
        if (file < 0 || file > 7 || rank < 0 || rank > 7) return false
        if (pieces.has(squareOf(file, rank))) return piece(df * step, dr * step, types)
      }
      return false
    })
  const pawnRank = by === 'w' ? -1 : 1
  return (
    piece(1, pawnRank, 'p') ||
    piece(-1, pawnRank, 'p') ||
    KNIGHT.some(([df, dr]) => piece(df, dr, 'n')) ||
    [...ORTHOGONAL, ...DIAGONAL].some(([df, dr]) => piece(df, dr, 'k')) ||
    slides(ORTHOGONAL, 'rq') ||
    slides(DIAGONAL, 'bq')
  )
}

/**
 * O som do lance `from`-`to`, na prioridade xeque, promoção, roque, captura e lance. Numa posição
 * que não veio desse lance (voltar, pular passo) a casa de origem está vazia e vale o lance comum.
 */
export function moveSound(before: Pieces, after: Pieces, from: Square, to: Square): Sound {
  const mover = before.get(from)
  const arrived = after.get(to)
  if (!mover || !arrived || mover.color !== arrived.color) return 'lance'
  const enemy = mover.color === 'w' ? 'b' : 'w'
  for (const [square, piece] of after) {
    if (piece.type === 'k' && piece.color === enemy && attacked(after, square, mover.color)) return 'xeque'
  }
  if (mover.type === 'p' && arrived.type !== 'p') return 'promocao'
  if (mover.type === 'k' && Math.abs(fileOf(from) - fileOf(to)) === 2) return 'roque'
  return after.size < before.size ? 'captura' : 'lance'
}
