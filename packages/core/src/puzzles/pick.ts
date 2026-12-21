import { PUZZLE_WINDOW } from '../contract/api'
import type { Puzzle } from '../contract/content'
import { type Rng, randomInt } from '../random'

export interface PickOptions {
  rating: number
  count: number
  /** Ids já resolvidos, que só entram se faltar quebra-cabeça novo na janela. */
  exclude: readonly string[]
}

/** O quebra-cabeça está a até 100 pontos do rating (PUZ-05). */
export function inPuzzleWindow(puzzle: Pick<Puzzle, 'rating'>, rating: number): boolean {
  return Math.abs(puzzle.rating - rating) <= PUZZLE_WINDOW
}

function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const list = [...items]
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(rng, i + 1)
    const held = list[i] as T
    list[i] = list[j] as T
    list[j] = held
  }
  return list
}

/**
 * Sorteia o próximo lote a até 100 pontos do rating (PUZ-05): primeiro entre
 * os que estão fora de `exclude`; se faltar, completa com os já resolvidos da
 * mesma janela. Nunca sai da janela, então o lote pode vir menor que `count`.
 */
export function pickPuzzles(pool: readonly Puzzle[], options: PickOptions, rng: Rng): Puzzle[] {
  const { rating, count } = options
  const skip = new Set(options.exclude)
  const fresh: Puzzle[] = []
  const repeated: Puzzle[] = []
  for (const puzzle of pool) {
    if (!inPuzzleWindow(puzzle, rating)) continue
    if (skip.has(puzzle.id)) repeated.push(puzzle)
    else fresh.push(puzzle)
  }
  const picked = shuffled(fresh, rng)
  if (picked.length < count) picked.push(...shuffled(repeated, rng))
  return picked.slice(0, Math.max(0, count))
}

/**
 * O próximo quebra-cabeça do lote guardado no aparelho. Pula os que saíram da
 * janela do rating atual e prefere os que a pessoa ainda não resolveu; se só
 * sobraram resolvidos dentro da janela (o servidor completou o lote com eles),
 * repete o primeiro. `null`: o lote não tem nada para este rating.
 */
export function nextFromBatch(batch: readonly Puzzle[], rating: number, solved: readonly string[]): Puzzle | null {
  const done = new Set(solved)
  const inWindow = batch.filter((puzzle) => inPuzzleWindow(puzzle, rating))
  return inWindow.find((puzzle) => !done.has(puzzle.id)) ?? inWindow[0] ?? null
}

/** Quantos quebra-cabeças do lote ainda servem: dentro da janela do rating e não resolvidos. */
export function usefulInBatch(batch: readonly Puzzle[], rating: number, solved: readonly string[]): number {
  const done = new Set(solved)
  return batch.filter((puzzle) => inPuzzleWindow(puzzle, rating) && !done.has(puzzle.id)).length
}

/** Com menos úteis que isto no lote, e com rede, a tela busca outro lote. */
export const BATCH_REFILL_BELOW = 5
