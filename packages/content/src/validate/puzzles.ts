import {
  type Position,
  PUZZLE_BATCH,
  PUZZLE_WINDOW,
  type Puzzle,
  pieceAt,
  positionFromFen,
  tryUci,
  turnOf,
} from '@pawnly/core'
import type { Violation } from '../types'

function finalPosition(start: Position, solution: readonly string[]): { pos: Position; mate: boolean } | number {
  let pos = start
  let mate = false
  for (const [index, uci] of solution.entries()) {
    const played = tryUci(pos, uci)
    if (!played.ok) return index
    pos = played.pos
    mate = played.move.mate
  }
  return { pos, mate }
}

/**
 * Regras dos quebra-cabeças (design, "Regras de conteúdo", PUZ-07). Devolve a
 * lista de violações; lista vazia quer dizer conteúdo válido.
 *
 * - ids únicos;
 * - `fen` é a posição que a pessoa vê: completo e legal, com os dois reis (N1);
 * - `lastMove` é o lance do adversário que levou a essa posição;
 * - `solution` alterna pessoa, adversário, pessoa (a pessoa faz o último
 *   lance) e todo lance é legal em sequência;
 * - `goal` bate com os temas `mateIn1` a `mateIn5` e com a linha: termina em
 *   xeque-mate, no número de lances declarado;
 * - todo item guarda a fonte, o link de origem e a licença.
 *
 * As metas da v1 ficam em `validatePuzzleTargets`, que só vale para o conteúdo
 * inteiro do repositório.
 */
export function validatePuzzles(puzzles: readonly Puzzle[]): Violation[] {
  const violations: Violation[] = []
  const add = (where: string, rule: string, message: string) => violations.push({ where, rule, message })

  const ids = new Set<string>()
  for (const puzzle of puzzles) {
    const where = puzzle.id
    if (ids.has(puzzle.id)) add(where, 'puzzle.duplicate_id', 'id repetido entre os quebra-cabeças')
    ids.add(puzzle.id)

    if (puzzle.source !== 'lichess' || puzzle.license !== 'CC0-1.0') {
      add(where, 'puzzle.license', 'só entra quebra-cabeça do Lichess, sob CC0-1.0')
    }
    if (puzzle.sourceUrl !== `https://lichess.org/training/${puzzle.id}`) {
      add(where, 'puzzle.source_url', 'o link de origem é https://lichess.org/training/<id>')
    }

    const themeGoal = puzzle.themes.map((theme) => /^mateIn([1-5])$/.exec(theme)?.[1]).find(Boolean)
    if (
      (themeGoal === undefined) !== (puzzle.goal === null) ||
      (puzzle.goal && Number(themeGoal) !== puzzle.goal.moves)
    ) {
      add(where, 'puzzle.goal_theme', 'o objetivo não bate com o tema mateIn do item')
    }

    if (puzzle.fen.trim().split(/\s+/).length !== 6) {
      add(where, 'puzzle.fen_incomplete', 'o FEN precisa das 6 partes')
      continue
    }
    const start = positionFromFen(puzzle.fen)
    if (!start.ok) {
      add(where, 'puzzle.fen_invalid', 'o FEN não é uma posição legal com os dois reis')
      continue
    }

    const moved = pieceAt(start.pos, puzzle.lastMove.slice(2, 4))
    if (
      moved === null ||
      moved.color === turnOf(start.pos) ||
      pieceAt(start.pos, puzzle.lastMove.slice(0, 2)) !== null
    ) {
      add(where, 'puzzle.last_move', `${puzzle.lastMove} não é o lance do adversário que levou a esta posição`)
    }

    if (puzzle.solution.length % 2 === 0) {
      add(where, 'puzzle.solution_parity', 'a solução alterna pessoa e adversário e termina num lance da pessoa')
    }
    const end = finalPosition(start.pos, puzzle.solution)
    if (typeof end === 'number') {
      add(where, 'puzzle.solution_illegal', `o lance ${end + 1} da solução (${puzzle.solution[end]}) não é legal`)
      continue
    }
    if (puzzle.goal) {
      if (!end.mate) add(where, 'puzzle.goal_not_mate', 'o objetivo é mate, mas a solução não termina em xeque-mate')
      if (puzzle.goal.moves !== (puzzle.solution.length + 1) / 2) {
        add(where, 'puzzle.goal_moves', `o objetivo diz mate em ${puzzle.goal.moves}, mas a solução tem outro tamanho`)
      }
    }
  }
  return violations
}

/**
 * Metas da v1 para o conjunto inteiro: 500 ou mais itens (spec, Goals), cada
 * faixa de 100 pontos de 500 a 2099 com 33 ou mais, e pelo menos um lote
 * completo (20) a até 100 pontos de qualquer rating que a pessoa pode ter,
 * de 600 a 2000 (PUZ-05).
 */
export const PUZZLE_TARGETS = {
  total: 500,
  bandFrom: 500,
  bandTo: 2099,
  bandSize: 100,
  perBand: 33,
  ratingFrom: 600,
  ratingTo: 2000,
  perWindow: PUZZLE_BATCH,
} as const

export function validatePuzzleTargets(puzzles: readonly Puzzle[]): Violation[] {
  const violations: Violation[] = []
  const targets = PUZZLE_TARGETS
  if (puzzles.length < targets.total) {
    violations.push({
      where: 'puzzles',
      rule: 'puzzles.total',
      message: `${puzzles.length} quebra-cabeças; a meta é ${targets.total} ou mais`,
    })
  }
  for (let start = targets.bandFrom; start <= targets.bandTo; start += targets.bandSize) {
    const count = puzzles.filter((puzzle) => puzzle.rating >= start && puzzle.rating < start + targets.bandSize).length
    if (count < targets.perBand) {
      violations.push({
        where: `puzzles@${start}`,
        rule: 'puzzles.band',
        message: `${count} na faixa de ${start} a ${start + targets.bandSize - 1}; a meta é ${targets.perBand} ou mais`,
      })
    }
  }
  for (let rating = targets.ratingFrom; rating <= targets.ratingTo; rating++) {
    const count = puzzles.filter((puzzle) => Math.abs(puzzle.rating - rating) <= PUZZLE_WINDOW).length
    if (count < targets.perWindow) {
      violations.push({
        where: `puzzles@${rating}`,
        rule: 'puzzles.window',
        message: `só ${count} a até ${PUZZLE_WINDOW} pontos do rating ${rating}; um lote tem ${targets.perWindow}`,
      })
      break
    }
  }
  return violations
}
