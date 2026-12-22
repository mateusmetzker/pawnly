/**
 * As falas de uma abertura, escritas a partir do conteúdo: a voz de cada `why`, a fala de abertura
 * de cada variação e uma fala por ideia-chave.
 */
import type { AulaAbertura, Fala, Opening } from '@pawnly/core'
import { chaveDaFala } from './voz'

const PECAS: Record<string, string> = { C: 'cavalo', B: 'bispo', T: 'torre', D: 'dama', R: 'rei' }

/** "Cf3" vira "o cavalo em f3", que a voz sabe dizer. */
export function falado(texto: string): string {
  const dito = texto.replace(/(?<![\p{L}\p{N}])([CBTDR])x?([a-h][1-8])(?![\p{L}\p{N}])/gu, (_, peca, casa) => {
    const artigo = peca === 'T' || peca === 'D' ? 'a' : 'o'
    return `${artigo} ${PECAS[peca]} em ${casa}`
  })
  return `${dito.charAt(0).toUpperCase()}${dito.slice(1)}`
}

export function fala(texto: string): Fala {
  return { texto, voz: chaveDaFala(texto), cenas: [] }
}

export function aulaDaVariacao(
  abertura: string,
  variacao: { name: string; tip: string; keyIdeas: string[] },
): AulaAbertura {
  return {
    abre: fala(`${abertura}, variação ${variacao.name}: ${variacao.tip}. Veja a linha.`),
    ideias: variacao.keyIdeas.map((ideia) => fala(falado(ideia))),
  }
}

type SemFalas = Omit<Opening, 'variations'> & {
  variations: (Omit<Opening['variations'][number], 'aula' | 'line'> & { line: { san: string; why: string }[] })[]
}

/** A abertura com todas as falas escritas. Rodar de novo não muda nada. */
export function comFalas(abertura: SemFalas): Opening {
  return {
    ...abertura,
    variations: abertura.variations.map((variacao) => ({
      ...variacao,
      line: variacao.line.map(({ san, why }) => ({ san, why, voz: chaveDaFala(why) })),
      aula: aulaDaVariacao(abertura.name, variacao),
    })),
  }
}
