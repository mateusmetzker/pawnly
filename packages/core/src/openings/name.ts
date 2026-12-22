/**
 * O nome da abertura na partida. Uma posição é reconhecida pelas peças, pela vez e pelos roques,
 * então outra ordem de lances que chegue a ela dá o mesmo nome. O app tem o espelho em
 * `apps/mobile/lib/rules`.
 */
import { startPosition, trySan } from '../chess/position'
import type { Opening } from '../contract/content'
import type { Color } from '../contract/primitives'

export interface NomeDaAbertura {
  openingId: string
  name: string
  /** Só quando uma única variação da abertura contém a posição. */
  variation: { id: string; name: string } | null
}

interface Entrada {
  openingId: string
  name: string
  color: Color
  variations: { id: string; name: string }[]
}

export type IndiceDeAberturas = ReadonlyMap<string, readonly Entrada[]>

export function chaveDaPosicao(fen: string): string {
  return fen.split(' ').slice(0, 3).join(' ')
}

export function indiceDeAberturas(openings: readonly Opening[]): IndiceDeAberturas {
  const indice = new Map<string, Entrada[]>()
  for (const opening of openings) {
    for (const variation of opening.variations) {
      let position = startPosition()
      for (const node of variation.line) {
        const feito = trySan(position, node.san)
        if (!feito.ok) break
        position = feito.pos
        const chave = chaveDaPosicao(position.fen)
        const entradas = indice.get(chave) ?? []
        indice.set(chave, entradas)
        let entrada = entradas.find((e) => e.openingId === opening.id)
        if (!entrada) {
          entrada = { openingId: opening.id, name: opening.name, color: opening.color, variations: [] }
          entradas.push(entrada)
        }
        if (!entrada.variations.some((v) => v.id === variation.id))
          entrada.variations.push({ id: variation.id, name: variation.name })
      }
    }
  }
  return indice
}

/**
 * O nome de uma posição: o da única abertura que a contém. Quando há aberturas das duas cores
 * (a Siciliana e "Contra a Siciliana"), valem as da cor que a pessoa joga.
 */
function nomeDaPosicao(indice: IndiceDeAberturas, fen: string, color: Color): NomeDaAbertura | null {
  const todas = indice.get(chaveDaPosicao(fen)) ?? []
  const daCor = todas.filter((e) => e.color === color)
  const candidatas = daCor.length > 0 ? daCor : todas
  const [unica] = candidatas
  if (candidatas.length !== 1 || !unica) return null
  return {
    openingId: unica.openingId,
    name: unica.name,
    variation: unica.variations.length === 1 ? (unica.variations[0] ?? null) : null,
  }
}

/** O nome que a partida mostra: o da última posição reconhecida. `fens` é a posição depois de cada lance. */
export function nomeNaPartida(indice: IndiceDeAberturas, fens: readonly string[], color: Color): NomeDaAbertura | null {
  for (let i = fens.length - 1; i >= 0; i--) {
    const nome = nomeDaPosicao(indice, fens[i] as string, color)
    if (nome) return nome
  }
  return null
}
