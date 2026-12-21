import { Chess, type Move as ChessJsMove, validateFen } from 'chess.js'
import type { Color } from '../contract/primitives'

/**
 * Posição e legalidade. `tryMove` é a única porta de mudança de posição (N1):
 * lance da pessoa, do motor, do conteúdo e do replay de partida salva passam
 * por aqui. As regras são do chess.js; nada fora desta pasta o importa.
 */

export type File = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h'
export type Rank = '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8'
export type Square = `${File}${Rank}`
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k'
export type PromotionPiece = 'q' | 'r' | 'b' | 'n'

export const FILES: readonly File[] = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
export const RANKS: readonly Rank[] = ['1', '2', '3', '4', '5', '6', '7', '8']
export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

/**
 * Uma posição imutável. `seen` guarda a chave de cada posição já ocorrida
 * nesta sequência de lances (a atual incluída), para a tripla repetição.
 */
export interface Position {
  readonly fen: string
  readonly seen: readonly string[]
}

export interface MoveInput {
  from: string
  to: string
  promotion?: string
}

export type MoveKind = 'normal' | 'capture' | 'en_passant' | 'castle_king' | 'castle_queen'

/** Um lance legal, já jogado ou possível. */
export interface Move {
  from: Square
  to: Square
  promotion?: PromotionPiece
  /** `from` + `to` + promoção, ex.: `g1f3`, `e7e8q`. */
  uci: string
  /** Notação algébrica com letras inglesas, ex.: `Nf3`. Para a tela use `sanPtBr`. */
  san: string
  piece: PieceType
  color: Color
  captured?: PieceType
  kind: MoveKind
  check: boolean
  mate: boolean
}

export type TryMoveResult = { ok: true; pos: Position; move: Move } | { ok: false; reason: 'illegal' }
export type PositionResult = { ok: true; pos: Position } | { ok: false; reason: 'invalid_fen' }

/** As quatro primeiras partes do FEN: peças, vez, roque e en passant. Duas posições iguais têm a mesma chave. */
function keyOf(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ')
}

function colorOf(c: 'w' | 'b'): Color {
  return c === 'w' ? 'white' : 'black'
}

function toMove(m: ChessJsMove): Move {
  const kind: MoveKind = m.isKingsideCastle()
    ? 'castle_king'
    : m.isQueensideCastle()
      ? 'castle_queen'
      : m.isEnPassant()
        ? 'en_passant'
        : m.isCapture()
          ? 'capture'
          : 'normal'
  const move: Move = {
    from: m.from as Square,
    to: m.to as Square,
    uci: `${m.from}${m.to}${m.promotion ?? ''}`,
    san: m.san,
    piece: m.piece as PieceType,
    color: colorOf(m.color),
    kind,
    check: m.san.endsWith('+') || m.san.endsWith('#'),
    mate: m.san.endsWith('#'),
  }
  if (m.promotion) move.promotion = m.promotion as PromotionPiece
  if (m.captured) move.captured = m.captured as PieceType
  return move
}

/** A posição inicial do xadrez. */
export function startPosition(): Position {
  return { fen: START_FEN, seen: [keyOf(START_FEN)] }
}

/** Abre uma posição a partir de um FEN completo e legal, com os dois reis. */
export function positionFromFen(fen: string): PositionResult {
  if (!validateFen(fen).ok) return { ok: false, reason: 'invalid_fen' }
  let game: Chess
  try {
    game = new Chess(fen)
  } catch {
    return { ok: false, reason: 'invalid_fen' }
  }
  // Quem não está na vez não pode estar em xeque: a posição não sai de lance legal.
  const parts = fen.split(' ')
  parts[1] = parts[1] === 'w' ? 'b' : 'w'
  parts[3] = '-'
  try {
    if (new Chess(parts.join(' '), { skipValidation: true }).inCheck()) return { ok: false, reason: 'invalid_fen' }
  } catch {
    return { ok: false, reason: 'invalid_fen' }
  }
  const normalized = game.fen()
  return { ok: true, pos: { fen: normalized, seen: [keyOf(normalized)] } }
}

/**
 * Tenta um lance. Legal: devolve a nova posição e o lance. Ilegal: devolve
 * `illegal` e a posição de entrada fica como estava. Promoção sem a peça
 * escolhida é ilegal.
 */
export function tryMove(pos: Position, input: MoveInput): TryMoveResult {
  const game = new Chess(pos.fen)
  let played: ChessJsMove
  try {
    played = game.move(
      input.promotion === undefined
        ? { from: input.from, to: input.to }
        : { from: input.from, to: input.to, promotion: input.promotion },
    )
  } catch {
    return { ok: false, reason: 'illegal' }
  }
  // O chess.js aceita `promotion` em lance que não promove; aqui o lance pedido tem de ser o jogado.
  if ((played.promotion ?? undefined) !== input.promotion) return { ok: false, reason: 'illegal' }
  const fen = game.fen()
  return { ok: true, pos: { fen, seen: [...pos.seen, keyOf(fen)] }, move: toMove(played) }
}

/** Divide um lance UCI em origem, destino e promoção. `null` se não for UCI. */
export function parseUci(uci: string): { from: Square; to: Square; promotion?: PromotionPiece } | null {
  const match = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(uci)
  if (!match) return null
  const parsed: { from: Square; to: Square; promotion?: PromotionPiece } = {
    from: match[1] as Square,
    to: match[2] as Square,
  }
  if (match[3]) parsed.promotion = match[3] as PromotionPiece
  return parsed
}

/** `tryMove` com o lance em UCI. */
export function tryUci(pos: Position, uci: string): TryMoveResult {
  const parsed = parseUci(uci)
  return parsed ? tryMove(pos, parsed) : { ok: false, reason: 'illegal' }
}

/** `tryMove` com o lance em SAN inglês (`Nf3`, `exd5`, `O-O`), como o conteúdo de aberturas escreve. */
export function trySan(pos: Position, san: string): TryMoveResult {
  const wanted = san.replace(/[+#!?]+$/, '')
  const found = legalMoves(pos).find((move) => move.san.replace(/[+#]+$/, '') === wanted)
  return found ? tryMove(pos, found) : { ok: false, reason: 'illegal' }
}

export type ReplayResult = { ok: true; pos: Position; moves: Move[] } | { ok: false; reason: 'illegal'; index: number }

/** Refaz uma sequência de lances UCI a partir de `start`. Para no primeiro lance ilegal e diz o índice. */
export function replay(start: Position, ucis: readonly string[]): ReplayResult {
  let pos = start
  const moves: Move[] = []
  for (const [index, uci] of ucis.entries()) {
    const result = tryUci(pos, uci)
    if (!result.ok) return { ok: false, reason: 'illegal', index }
    pos = result.pos
    moves.push(result.move)
  }
  return { ok: true, pos, moves }
}

/** Todos os lances legais da posição. */
export function legalMoves(pos: Position): Move[] {
  return new Chess(pos.fen).moves({ verbose: true }).map(toMove)
}

/** Para cada casa com peça que pode mover, as casas de destino. É o `dests` do tabuleiro. */
export function legalDests(pos: Position): Record<string, string[]> {
  const dests: Record<string, string[]> = {}
  for (const move of legalMoves(pos)) {
    const list = dests[move.from] ?? []
    dests[move.from] = list
    if (!list.includes(move.to)) list.push(move.to)
  }
  return dests
}

export function turnOf(pos: Position): Color {
  return pos.fen.split(' ')[1] === 'b' ? 'black' : 'white'
}

export interface PieceOnBoard {
  square: Square
  type: PieceType
  color: Color
}

/** As peças da posição, de a8 a h1. */
export function piecesOf(pos: Position): PieceOnBoard[] {
  const pieces: PieceOnBoard[] = []
  for (const row of new Chess(pos.fen).board()) {
    for (const cell of row) {
      if (cell) pieces.push({ square: cell.square as Square, type: cell.type as PieceType, color: colorOf(cell.color) })
    }
  }
  return pieces
}

export function pieceAt(pos: Position, square: string): PieceOnBoard | null {
  return piecesOf(pos).find((piece) => piece.square === square) ?? null
}

export function isCheck(pos: Position): boolean {
  return new Chess(pos.fen).inCheck()
}

export function isCheckmate(pos: Position): boolean {
  return new Chess(pos.fen).isCheckmate()
}

export function isStalemate(pos: Position): boolean {
  return new Chess(pos.fen).isStalemate()
}

export function isInsufficientMaterial(pos: Position): boolean {
  return new Chess(pos.fen).isInsufficientMaterial()
}

/** Regra dos 50 lances: 100 meios-lances sem captura nem lance de peão. */
export function isFiftyMoves(pos: Position): boolean {
  return Number(pos.fen.split(' ')[4]) >= 100
}

/** A posição atual já ocorreu três vezes nesta sequência de lances. */
export function isThreefold(pos: Position): boolean {
  const current = keyOf(pos.fen)
  let count = 0
  for (const key of pos.seen) if (key === current) count++
  return count >= 3
}
