import type { OpeningVariation } from '../contract/content'
import type { Rng } from '../random'

/**
 * Sorteia a variação do treino pelo peso, fora a do treino anterior (OPN-02).
 *
 * STUB do S1: devolve a primeira variação. O S4 entrega o sorteio.
 */
export function pickVariation<V extends Pick<OpeningVariation, 'id' | 'weight'>>(
  variations: readonly V[],
  _lastId: string | null,
  _rng: Rng,
): V | null {
  return variations[0] ?? null
}
