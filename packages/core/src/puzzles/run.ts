import { type Move, type Position, positionFromFen, type Square, tryUci, turnOf } from '../chess/position'
import type { Puzzle } from '../contract/content'
import type { Color } from '../contract/primitives'
import type { PuzzleOutcome } from '../contract/progress'
import { judgePuzzleMove } from './judge'

/**
 * Um quebra-cabeça em andamento, como valor puro: a tela guarda o `PuzzleRun`
 * e desenha a partir dele.
 *
 * - `your_turn`: espera o lance da pessoa;
 * - `reply`: o lance foi certo e o adversário responde em seguida (PUZ-02);
 * - `solved`: fim, por chegar ao último lance da solução ou por dar mate.
 */
export type PuzzlePhase = 'your_turn' | 'reply' | 'solved'

export interface PuzzleRun {
  readonly puzzle: Puzzle
  readonly pos: Position
  /** A cor da pessoa: quem joga na posição inicial. */
  readonly color: Color
  /** Índice, em `puzzle.solution`, do próximo lance. */
  readonly ply: number
  readonly phase: PuzzlePhase
  /** Lances errados até aqui (PUZ-03). */
  readonly misses: number
  /** A pessoa pediu dica (PUZ-04). */
  readonly hintUsed: boolean
  /** O último lance no tabuleiro, em UCI. Começa no lance do adversário que montou a posição. */
  readonly lastMove: string
}

/** Abre o quebra-cabeça na posição que a pessoa vê. `null` se o FEN não for uma posição legal. */
export function startPuzzle(puzzle: Puzzle): PuzzleRun | null {
  const opened = positionFromFen(puzzle.fen)
  if (!opened.ok) return null
  return {
    puzzle,
    pos: opened.pos,
    color: turnOf(opened.pos),
    ply: 0,
    phase: 'your_turn',
    misses: 0,
    hintUsed: false,
    lastMove: puzzle.lastMove,
  }
}

export type PuzzleMoveResult =
  | { verdict: 'correct'; run: PuzzleRun; move: Move }
  | { verdict: 'wrong'; run: PuzzleRun }
  | { verdict: 'ignored'; run: PuzzleRun }

/**
 * O lance da pessoa. Certo: a posição anda e o quebra-cabeça fica resolvido
 * (último lance, ou mate) ou espera a resposta do adversário. Errado: a
 * posição fica como estava e conta um erro, sem outra penalidade (PUZ-03).
 * Lance ilegal ou fora da vez da pessoa é ignorado: o tabuleiro já o recusou.
 */
export function playPuzzleMove(run: PuzzleRun, uci: string): PuzzleMoveResult {
  const expected = run.puzzle.solution[run.ply]
  if (run.phase !== 'your_turn' || expected === undefined) return { verdict: 'ignored', run }
  const played = tryUci(run.pos, uci)
  if (!played.ok) return { verdict: 'ignored', run }
  if (judgePuzzleMove(run.pos, uci, expected) === 'wrong') {
    return { verdict: 'wrong', run: { ...run, misses: run.misses + 1 } }
  }
  const ply = run.ply + 1
  const solved = played.move.mate || ply >= run.puzzle.solution.length
  return {
    verdict: 'correct',
    move: played.move,
    run: { ...run, pos: played.pos, ply, phase: solved ? 'solved' : 'reply', lastMove: uci },
  }
}

/** A resposta do adversário: o próximo lance da solução. Depois dela a vez volta para a pessoa. */
export function playPuzzleReply(run: PuzzleRun): { run: PuzzleRun; move: Move | null } {
  const reply = run.puzzle.solution[run.ply]
  if (run.phase !== 'reply' || reply === undefined) return { run, move: null }
  const played = tryUci(run.pos, reply)
  // Conteúdo validado nunca chega aqui com lance ilegal; se chegar, o quebra-cabeça acaba onde está.
  if (!played.ok) return { run: { ...run, phase: 'solved' }, move: null }
  const ply = run.ply + 1
  const over = ply >= run.puzzle.solution.length
  return {
    run: { ...run, pos: played.pos, ply, phase: over ? 'solved' : 'your_turn', lastMove: reply },
    move: played.move,
  }
}

/**
 * A dica (PUZ-04): a casa da peça que a pessoa deve mover agora, e o
 * quebra-cabeça marcado como resolvido com ajuda. Fora da vez da pessoa não há dica.
 */
export function takePuzzleHint(run: PuzzleRun): { run: PuzzleRun; square: Square | null } {
  const expected = run.puzzle.solution[run.ply]
  if (run.phase !== 'your_turn' || expected === undefined) return { run, square: null }
  return { run: { ...run, hintUsed: true }, square: expected.slice(0, 2) as Square }
}

/** Como o quebra-cabeça foi resolvido: com ajuda, com erro ou limpo. É a mesma regra do fold. */
export function puzzleOutcome(run: Pick<PuzzleRun, 'misses' | 'hintUsed'>): PuzzleOutcome {
  return run.hintUsed ? 'help' : run.misses > 0 ? 'retry' : 'clean'
}
