/**
 * Leitura do FEN só para desenhar. Aqui não há regra de xadrez: quem diz o que é lance legal
 * é o core, e o resultado chega ao tabuleiro pelas props `fen` e `dests`.
 */
export type Square = string
export type PieceColor = 'w' | 'b'
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k'
export type Orientation = 'white' | 'black'

export interface Piece {
  color: PieceColor
  type: PieceType
}

export interface Position {
  /** Casa -> peça, só das casas ocupadas. */
  pieces: ReadonlyMap<Square, Piece>
  /** De quem é a vez, quando o FEN diz. */
  turn: PieceColor | null
}

const FILES = 'abcdefgh'
const PIECE_TYPES = 'pnbrqk'

function isPieceType(letter: string): letter is PieceType {
  return letter.length === 1 && PIECE_TYPES.includes(letter)
}

/** Nome da casa a partir da coluna (0 = a) e da fila (1 a 8). */
export function squareName(file: number, rank: number): Square {
  return `${FILES.charAt(file)}${rank}`
}

/** Lê o campo de peças e o de vez. Pedaço que não é FEN é pulado; nunca lança erro. */
export function parseFen(fen: string): Position {
  const [placement = '', turn] = fen.trim().split(/\s+/)
  const pieces = new Map<Square, Piece>()
  const rows = placement.split('/')
  for (let row = 0; row < 8; row++) {
    let file = 0
    for (const letter of rows[row] ?? '') {
      if (letter >= '1' && letter <= '8') {
        file += Number(letter)
        continue
      }
      const type = letter.toLowerCase()
      if (file < 8 && isPieceType(type)) {
        pieces.set(squareName(file, 8 - row), { color: letter === type ? 'b' : 'w', type })
      }
      file++
    }
  }
  return { pieces, turn: turn === 'w' || turn === 'b' ? turn : null }
}

/** Casa que aparece na coluna e na linha da tela (0,0 é o canto de cima à esquerda). */
export function squareAt(col: number, row: number, orientation: Orientation): Square {
  return orientation === 'white' ? squareName(col, 8 - row) : squareName(7 - col, row + 1)
}

/** Coluna e linha da tela em que a casa é desenhada. */
export function placeOf(square: Square, orientation: Orientation): { col: number; row: number } {
  const file = FILES.indexOf(square.charAt(0))
  const rank = Number(square.charAt(1))
  return orientation === 'white' ? { col: file, row: 8 - rank } : { col: 7 - file, row: rank - 1 }
}

/** Casa clara ou escura: a1 é escura. */
export function isLightSquare(square: Square): boolean {
  return (FILES.indexOf(square.charAt(0)) + Number(square.charAt(1)) - 1) % 2 === 1
}

export function isSquare(text: string): boolean {
  return /^[a-h][1-8]$/.test(text)
}
