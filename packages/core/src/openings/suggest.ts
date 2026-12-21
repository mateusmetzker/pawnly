import type { Snapshot } from '../contract/snapshot'

/**
 * A abertura que o atalho da tela inicial oferece: a primeira, na ordem do
 * conteúdo, que ainda tem variação por ver; com todas vistas, a primeira.
 * Sem aberturas, `null`.
 */
export function suggestOpening<O extends { id: string; variations: readonly unknown[] }>(
  openings: readonly O[],
  items: Snapshot['openings']['items'],
): O | null {
  const pending = openings.find((opening) => {
    const seen = Object.hasOwn(items, opening.id) ? (items[opening.id]?.seen.length ?? 0) : 0
    return seen < opening.variations.length
  })
  return pending ?? openings[0] ?? null
}
