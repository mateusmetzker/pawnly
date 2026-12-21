import type { Puzzle } from '../contract/content'
import type { Rng } from '../random'

export interface PickOptions {
  rating: number
  count: number
  /** Ids já resolvidos, que só entram se faltar quebra-cabeça novo na janela. */
  exclude: readonly string[]
}

/**
 * Sorteia o próximo lote a até 100 pontos do rating (PUZ-05).
 *
 * STUB do S1: devolve lista vazia. O S3 entrega a regra do design ("Próximo
 * quebra-cabeça").
 */
export function pickPuzzles(_pool: readonly Puzzle[], _options: PickOptions, _rng: Rng): Puzzle[] {
  return []
}

/**
 * O próximo quebra-cabeça do lote guardado no aparelho, pulando os que saíram
 * da janela do rating atual e os já resolvidos.
 *
 * STUB do S1: devolve `null`.
 */
export function nextFromBatch(_batch: readonly Puzzle[], _rating: number, _solved: readonly string[]): Puzzle | null {
  return null
}
