import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  type Color,
  isStalemate,
  type Lesson,
  legalMoves,
  type Move,
  type PieceOnBoard,
  type PieceType,
  type Position,
  piecesOf,
  positionFromFen,
  sanPtBr,
  tryMove,
  tryUci,
} from '@pawnly/core'
import { z } from 'zod'
import type { Violation } from '../types'

/**
 * A revisão automática das lições (DA-15). Cada lição tem um arquivo em
 * `data/lessons/review/<id>.json` que diz, passo a passo, o que o lance
 * esperado É: o lance em notação PT-BR (que já carrega captura, xeque, mate,
 * promoção e roque) e as afirmações de tática que o texto faz (garfo, cravada,
 * espeto, descoberto...). O validador confere cada afirmação na posição.
 *
 * O formato da lição é contrato da API e não leva esses campos: a revisão é
 * um arquivo ao lado, lido só pelos testes.
 */

/** Como DA-15 manda marcar o conteúdo que nenhum enxadrista leu. */
export const AUTO_REVIEW = 'revisão automática'

const SquareSchema = z.string().regex(/^[a-h][1-8]$/)
const PairSchema = z.tuple([SquareSchema, SquareSchema])

export const StepReviewSchema = z.strictObject({
  /** Os lances de `expected`, na mesma ordem, em notação PT-BR: `Cc7+`, `exd5`, `e8=D`, `O-O`, `Ta8#`. */
  moves: z.array(z.string().min(2).max(8)).min(1).max(8),
  /** A posição do passo é a do passo anterior depois do lance esperado e de uma resposta legal. */
  follows: z.literal(true).optional(),
  /** O lance é uma captura en passant. */
  enPassant: z.literal(true).optional(),
  /** O lance afoga o adversário de propósito. */
  stalemate: z.literal(true).optional(),
  /** Outros lances (PT-BR) que afogariam o adversário; o esperado não afoga. */
  wouldStalemate: z.array(z.string().min(2).max(8)).min(1).optional(),
  /** Garfo: a peça movida passa a atacar as peças adversárias destas casas (duas ou mais). */
  fork: z.array(SquareSchema).min(2).optional(),
  /** Cravada: [peça cravada, peça mais valiosa atrás dela], na linha da peça movida. */
  pin: PairSchema.optional(),
  /** Espeto: [peça mais valiosa da frente, peça atrás dela], na linha da peça movida. */
  skewer: PairSchema.optional(),
  /** Descoberto: [peça que ganha a linha, alvo adversário]; a peça movida saiu do caminho. */
  discovered: PairSchema.optional(),
  /** Depois do lance, duas peças dão xeque ao mesmo tempo. */
  doubleCheck: z.literal(true).optional(),
  /** A peça movida passa a atacar as peças adversárias destas casas. */
  attacks: z.array(SquareSchema).min(1).optional(),
  /** A peça movida passa a defender as peças próprias destas casas. */
  defends: z.array(SquareSchema).min(1).optional(),
  /** Sacrifício: a peça movida pode ser capturada e vale mais do que o que capturou. */
  sacrifice: z.literal(true).optional(),
  /** O lance captura a peça que defendia a casa: [casa do defensor, casa defendida]. */
  removesDefender: PairSchema.optional(),
  /** Depois do lance, os reis ficam frente a frente com uma casa entre eles e a vez é do adversário. */
  opposition: z.literal(true).optional(),
  /** Depois do lance, o peão desta casa é passado: nenhum peão adversário à frente, na coluna dele ou nas vizinhas. */
  passed: SquareSchema.optional(),
  /** Qualquer que seja a resposta, quem jogou dá mate no lance seguinte. */
  mateNext: z.literal(true).optional(),
})
export type StepReview = z.infer<typeof StepReviewSchema>

export const LessonReviewSchema = z.strictObject({
  /** Quem revisou a lição com os textos. Sem enxadrista, `revisão automática` (DA-15). */
  reviewedBy: z.string().min(1).max(80),
  steps: z.array(StepReviewSchema).min(1).max(8),
})
export type LessonReview = z.infer<typeof LessonReviewSchema>

export interface ReviewsRead {
  reviews: Record<string, LessonReview>
  violations: Violation[]
}

/** Lê `review/<id>.json` de uma pasta de lições. Arquivo que não é JSON ou foge do schema vira violação. */
export function readLessonReviews(lessonsDir: string): ReviewsRead {
  const dir = join(lessonsDir, 'review')
  const reviews: Record<string, LessonReview> = {}
  const violations: Violation[] = []
  if (!existsSync(dir)) return { reviews, violations }
  for (const name of readdirSync(dir).sort()) {
    if (!name.endsWith('.json')) continue
    const where = `lessons/review/${name}`
    let raw: unknown
    try {
      raw = JSON.parse(readFileSync(join(dir, name), 'utf8'))
    } catch (error) {
      violations.push({
        where,
        rule: 'file.unreadable',
        message: error instanceof Error ? error.message : String(error),
      })
      continue
    }
    const parsed = LessonReviewSchema.safeParse(raw)
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        violations.push({ where: `${where}:${issue.path.join('.')}`, rule: 'schema', message: issue.message })
      }
      continue
    }
    reviews[name.slice(0, -'.json'.length)] = parsed.data
  }
  return { reviews, violations }
}

// ---- geometria do tabuleiro: quem ataca o quê, numa posição parada ----

type Board = Map<string, PieceOnBoard>
type Step = readonly [number, number]

const FILES = 'abcdefgh'
const ROOK: readonly Step[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]
const BISHOP: readonly Step[] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
]
const KNIGHT: readonly Step[] = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
]
const LINES: Readonly<Record<'r' | 'b' | 'q', readonly Step[]>> = { r: ROOK, b: BISHOP, q: [...ROOK, ...BISHOP] }
const VALUE: Readonly<Record<PieceType, number>> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }

function boardOf(pos: Position): Board {
  return new Map(piecesOf(pos).map((piece) => [piece.square, piece]))
}

function shift(square: string, [df, dr]: Step, times = 1): string | null {
  const file = FILES.indexOf(square.charAt(0)) + df * times
  const rank = Number(square.charAt(1)) + dr * times
  return file < 0 || file > 7 || rank < 1 || rank > 8 ? null : `${FILES.charAt(file)}${rank}`
}

/** As casas de uma linha a partir de `from`, até a borda. */
function lineFrom(from: string, step: Step): string[] {
  const squares: string[] = []
  for (let next = shift(from, step); next !== null; next = shift(next, step)) squares.push(next)
  return squares
}

/** As casas que a peça de `from` ataca. Peça de linha para na primeira peça que encontra, que entra na lista. */
function attackedFrom(board: Board, from: string): string[] {
  const piece = board.get(from)
  if (!piece) return []
  const jumps = (steps: readonly Step[]) => steps.flatMap((step) => shift(from, step) ?? [])
  if (piece.type === 'n') return jumps(KNIGHT)
  if (piece.type === 'k') return jumps(LINES.q)
  if (piece.type === 'p') {
    const forward = piece.color === 'white' ? 1 : -1
    return jumps([
      [1, forward],
      [-1, forward],
    ])
  }
  const attacked: string[] = []
  for (const step of LINES[piece.type]) {
    for (const square of lineFrom(from, step)) {
      attacked.push(square)
      if (board.has(square)) break
    }
  }
  return attacked
}

/** As casas das peças de `color` que atacam `target`. */
function attackersOf(board: Board, target: string, color: Color): string[] {
  return [...board.values()]
    .filter((piece) => piece.color === color && attackedFrom(board, piece.square).includes(target))
    .map((piece) => piece.square)
}

/** As duas primeiras peças na linha que sai de `from` e passa por `through`, ou `null` se não há linha. */
function firstTwoOnLine(board: Board, from: string, through: string): [PieceOnBoard?, PieceOnBoard?] | null {
  const piece = board.get(from)
  if (!piece || !(piece.type in LINES)) return null
  for (const step of LINES[piece.type as 'r' | 'b' | 'q']) {
    const line = lineFrom(from, step)
    if (!line.includes(through)) continue
    const found = line.flatMap((square) => board.get(square) ?? [])
    return [found[0], found[1]]
  }
  return null
}

function kingOf(board: Board, color: Color): string | undefined {
  return [...board.values()].find((piece) => piece.type === 'k' && piece.color === color)?.square
}

function other(color: Color): Color {
  return color === 'white' ? 'black' : 'white'
}

function findSan(pos: Position, san: string): Move | undefined {
  const wanted = san.replace(/[+#]+$/, '')
  return legalMoves(pos).find((move) => sanPtBr(move.san).replace(/[+#]+$/, '') === wanted)
}

/** A parte do FEN que identifica a posição: peças, vez, roque e en passant. */
function keyOf(pos: Position): string {
  return pos.fen.split(' ').slice(0, 4).join(' ')
}

// ---- o que o texto diz das peças ----

const PIECE_WORDS: Readonly<Record<string, PieceType>> = {
  peão: 'p',
  cavalo: 'n',
  bispo: 'b',
  torre: 'r',
  dama: 'q',
  rei: 'k',
}
const WHITE_WORD = /^branc/
const PLACED = /\b(peão|cavalo|bispo|torre|dama|rei)(?: (branc[oa]|pret[oa]))? (?:de|em) ([a-h][1-8])\b/gi

/**
 * Toda frase do tipo "cavalo de g1" ou "peão preto em e5" tem de ser verdade
 * no tabuleiro do passo, antes ou depois do lance esperado.
 */
function misplacedPieces(text: string, boards: readonly Board[]): string[] {
  const wrong: string[] = []
  for (const match of text.matchAll(PLACED)) {
    const type = PIECE_WORDS[(match[1] as string).toLowerCase()]
    const color: Color | null = match[2] ? (WHITE_WORD.test(match[2].toLowerCase()) ? 'white' : 'black') : null
    const square = match[3] as string
    const there = boards.some((board) => {
      const piece = board.get(square)
      return piece !== undefined && piece.type === type && (color === null || piece.color === color)
    })
    if (!there) wrong.push(match[0])
  }
  return wrong
}

// ---- as afirmações de um passo ----

interface Played {
  before: Position
  after: Position
  move: Move
}

function checkClaims(review: StepReview, played: Played, add: (rule: string, message: string) => void): void {
  const { before, after, move } = played
  const board = boardOf(after)
  const boardBefore = boardOf(before)
  const mine = move.color
  const theirs = other(mine)
  const enemyAt = (square: string) => board.get(square)?.color === theirs
  const moverAttacks = attackedFrom(board, move.to)

  if ((move.kind === 'en_passant') !== (review.enPassant === true)) {
    add('review.en_passant', `${move.uci}: a revisão e o lance discordam sobre ser en passant`)
  }
  if (isStalemate(after) !== (review.stalemate === true)) {
    add('review.stalemate', `${move.uci}: a revisão e o lance discordam sobre afogar o adversário`)
  }
  for (const san of review.wouldStalemate ?? []) {
    const alternative = findSan(before, san)
    const result = alternative ? tryMove(before, alternative) : null
    if (!result?.ok || !isStalemate(result.pos)) add('review.would_stalemate', `${san} não afoga o adversário`)
  }
  if (review.fork) {
    const missed = review.fork.filter((square) => !enemyAt(square) || !moverAttacks.includes(square))
    if (missed.length > 0) add('review.fork', `${move.uci}: a peça movida não ataca peça adversária em ${missed}`)
  }
  for (const [rule, pair] of [
    ['review.pin', review.pin],
    ['review.skewer', review.skewer],
  ] as const) {
    if (!pair) continue
    const [front, behind] = pair
    const line = firstTwoOnLine(board, move.to, front)
    const a = line?.[0]
    const b = line?.[1]
    const onLine = a?.square === front && b?.square === behind && a.color === theirs && b.color === theirs
    const order =
      a && b ? (rule === 'review.pin' ? VALUE[b.type] > VALUE[a.type] : VALUE[a.type] > VALUE[b.type]) : false
    if (!onLine || !order) add(rule, `${move.uci}: ${front} e ${behind} não estão assim na linha da peça movida`)
  }
  if (review.discovered) {
    const [unveiled, target] = review.discovered
    const now = unveiled !== move.to && board.get(unveiled)?.color === mine && enemyAt(target)
    const opened =
      attackedFrom(board, unveiled).includes(target) && !attackedFrom(boardBefore, unveiled).includes(target)
    if (!now || !opened) add('review.discovered', `${move.uci}: a peça de ${unveiled} não ganhou a linha até ${target}`)
  }
  if (review.doubleCheck) {
    const king = kingOf(board, theirs)
    if (!king || attackersOf(board, king, mine).length < 2) add('review.double_check', `${move.uci} não é xeque duplo`)
  }
  if (review.attacks) {
    const missed = review.attacks.filter((square) => !enemyAt(square) || !moverAttacks.includes(square))
    if (missed.length > 0) add('review.attacks', `${move.uci}: a peça movida não ataca peça adversária em ${missed}`)
  }
  if (review.defends) {
    const missed = review.defends.filter(
      (square) => board.get(square)?.color !== mine || !moverAttacks.includes(square),
    )
    if (missed.length > 0) add('review.defends', `${move.uci}: a peça movida não defende peça própria em ${missed}`)
  }
  if (review.sacrifice) {
    const canBeTaken = legalMoves(after).some((reply) => reply.to === move.to && reply.captured !== undefined)
    const gained = move.captured ? VALUE[move.captured] : 0
    if (!canBeTaken || VALUE[move.piece] <= gained) add('review.sacrifice', `${move.uci} não entrega material`)
  }
  if (review.removesDefender) {
    const [defender, defended] = review.removesDefender
    const defendedBefore =
      boardBefore.get(defender)?.color === theirs && attackedFrom(boardBefore, defender).includes(defended)
    if (!defendedBefore || move.to !== defender || move.captured === undefined) {
      add('review.removes_defender', `${move.uci} não captura em ${defender} a peça que defendia ${defended}`)
    }
  }
  if (review.opposition) {
    const [a, b] = [kingOf(board, mine), kingOf(board, theirs)]
    const files = a && b ? Math.abs(FILES.indexOf(a.charAt(0)) - FILES.indexOf(b.charAt(0))) : -1
    const ranks = a && b ? Math.abs(Number(a.charAt(1)) - Number(b.charAt(1))) : -1
    if (!((files === 0 && ranks === 2) || (files === 2 && ranks === 0))) {
      add('review.opposition', `${move.uci}: os reis não ficam em oposição`)
    }
  }
  if (review.passed) {
    const pawn = board.get(review.passed)
    const file = FILES.indexOf(review.passed.charAt(0))
    const rank = Number(review.passed.charAt(1))
    const blocked = [...board.values()].some((piece) => {
      if (piece.type !== 'p' || piece.color !== theirs) return false
      const ahead = mine === 'white' ? Number(piece.square.charAt(1)) > rank : Number(piece.square.charAt(1)) < rank
      return ahead && Math.abs(FILES.indexOf(piece.square.charAt(0)) - file) <= 1
    })
    if (pawn?.type !== 'p' || pawn.color !== mine || blocked)
      add('review.passed', `${review.passed} não é peão passado`)
  }
  if (review.mateNext) {
    const replies = legalMoves(after)
    const forced =
      replies.length > 0 &&
      replies.every((reply) => {
        const next = tryMove(after, reply)
        return next.ok && legalMoves(next.pos).some((answer) => answer.mate)
      })
    if (!forced) add('review.mate_next', `${move.uci}: há resposta que evita o mate no lance seguinte`)
  }
}

/**
 * Confere a revisão de cada lição contra as posições e os textos:
 *
 * - toda lição tem revisão, com um registro por passo e `reviewedBy` preenchido;
 * - o lance anotado em PT-BR é o lance esperado (e com ele captura, xeque, mate, promoção e roque);
 * - en passant e afogamento são declarados quando acontecem, e só então;
 * - se a posição tem mate em 1, todo lance que dá mate é esperado;
 * - cada afirmação de tática vale na posição depois do lance;
 * - "peça de/em casa" nos textos do passo bate com o tabuleiro.
 */
export function validateLessonReviews(
  lessons: readonly Lesson[],
  reviews: Readonly<Record<string, LessonReview>>,
): Violation[] {
  const violations: Violation[] = []
  const known = new Set(lessons.map((lesson) => lesson.id))
  for (const id of Object.keys(reviews)) {
    if (!known.has(id))
      violations.push({ where: id, rule: 'review.orphan', message: 'revisão de lição que não existe' })
  }

  for (const lesson of lessons) {
    const review = Object.hasOwn(reviews, lesson.id) ? reviews[lesson.id] : undefined
    if (!review) {
      violations.push({ where: lesson.id, rule: 'review.missing', message: 'a lição não tem arquivo de revisão' })
      continue
    }
    if (review.steps.length !== lesson.steps.length) {
      violations.push({
        where: lesson.id,
        rule: 'review.step_count',
        message: `a revisão tem ${review.steps.length} passos e a lição, ${lesson.steps.length}`,
      })
      continue
    }

    let previous: Played | null = null
    lesson.steps.forEach((step, index) => {
      const where = `${lesson.id}#${index + 1}`
      const add = (rule: string, message: string) => violations.push({ where, rule, message })
      const stepReview = review.steps[index] as StepReview
      const opened = positionFromFen(step.fen)
      const last = previous
      previous = null
      if (!opened.ok) return

      if (stepReview.follows) {
        const reached =
          last !== null &&
          legalMoves(last.after).some((reply) => {
            const next = tryMove(last.after, reply)
            return next.ok && keyOf(next.pos) === keyOf(opened.pos)
          })
        if (!reached) add('review.follows', 'a posição não sai do passo anterior com o lance esperado e uma resposta')
      }
      if (stepReview.moves.length !== step.expected.length) {
        add(
          'review.moves',
          `a revisão anota ${stepReview.moves.length} lances e o passo espera ${step.expected.length}`,
        )
        return
      }

      // Mate em 1 na posição é sempre resposta certa: quem acha outro mate não pode ouvir "tente de novo".
      const mates = legalMoves(opened.pos).filter((move) => move.mate && !step.expected.includes(move.uci))
      if (mates.length > 0) {
        add('review.other_mate', `${mates.map((move) => sanPtBr(move.san)).join(', ')} também dá mate e não é esperado`)
      }

      const played: Played[] = []
      step.expected.forEach((uci, at) => {
        const result = tryUci(opened.pos, uci)
        if (!result.ok) return
        const san = sanPtBr(result.move.san)
        if (san !== stepReview.moves[at])
          add('review.moves', `${uci} é ${san}, e a revisão anota ${stepReview.moves[at]}`)
        played.push({ before: opened.pos, after: result.pos, move: result.move })
      })
      for (const each of played) checkClaims(stepReview, each, add)
      previous = played[0] ?? null

      const boards = [boardOf(opened.pos), ...played.map((each) => boardOf(each.after))]
      for (const [field, text] of [
        ['instruction', step.instruction],
        ['hint', step.hint],
        ['success', step.success],
      ] as const) {
        for (const phrase of misplacedPieces(text, boards)) {
          add('review.text_piece', `${field} diz "${phrase}", e a peça não está lá antes nem depois do lance`)
        }
      }
    })
  }
  return violations
}
