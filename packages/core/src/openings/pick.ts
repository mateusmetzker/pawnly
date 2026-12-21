import type { OpeningVariation } from '../contract/content'
import type { Rng } from '../random'

/**
 * Sorteia a variação do treino pelo peso, fora a do treino anterior (OPN-02).
 * Com uma variação só, ou quando a anterior é a única, usa ela. Lista vazia
 * devolve `null`.
 */
export function pickVariation<V extends Pick<OpeningVariation, 'id' | 'weight'>>(
  variations: readonly V[],
  lastId: string | null,
  rng: Rng,
): V | null {
  const others = variations.filter((variation) => variation.id !== lastId)
  const pool = others.length > 0 ? others : variations
  const total = pool.reduce((sum, variation) => sum + variation.weight, 0)
  let mark = rng() * total
  for (const variation of pool) {
    mark -= variation.weight
    if (mark < 0) return variation
  }
  // Só chega aqui por arredondamento na última fatia (ou com a lista vazia).
  return pool[pool.length - 1] ?? null
}
