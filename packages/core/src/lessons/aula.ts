/**
 * O relógio de uma fala da aula: quando cada palavra é dita e quando cada cena começa. Com as
 * marcas do áudio os tempos são os da voz; sem elas, uma estimativa pelo tamanho das palavras,
 * que também serve à legenda sem som.
 */
import type { Fala } from '../contract/content'

/** `[início em ms, fim em ms, índice do primeiro caractere da palavra]`, como o gerador grava. */
export type Marca = readonly [number, number, number]

export interface PalavraDita {
  texto: string
  /** Índice do primeiro caractere na fala. */
  inicio: number
  /** Quando começa e termina de ser dita, em ms. */
  de: number
  ate: number
  silabas: number
}

export function palavrasDaFala(texto: string, marcas?: readonly Marca[]): PalavraDita[] {
  let t = 250
  return [...texto.matchAll(/\S+/g)].map((m) => {
    const palavra = m[0]
    const inicio = m.index
    const dura = 110 + palavra.length * 55
    const marca = marcas?.find(([, , c]) => c >= inicio && c < inicio + palavra.length)
    const de = marca?.[0] ?? t
    const ate = marca?.[1] ?? t + dura
    t = ate + (/[.!?:]$/.test(palavra) ? 420 : /,$/.test(palavra) ? 200 : 60)
    const silabas = Math.max(1, palavra.match(/[aeiouáéíóúâêôãõà]+/gi)?.length ?? 0)
    return { texto: palavra, inicio, de, ate, silabas }
  })
}

/** Quando a fala acaba, para o modo sem som. */
export function fimDaFala(palavras: readonly PalavraDita[]): number {
  return (palavras.at(-1)?.ate ?? 0) + 500
}

/** O instante de cada cena: o da palavra em que o trecho `em` começa. Vem em ordem de tempo. */
export function cenasNoTempo(fala: Fala, palavras: readonly PalavraDita[]) {
  return fala.cenas
    .map((cena) => {
      const i = fala.texto.indexOf(cena.em)
      const palavra = palavras.find((p) => i >= p.inicio && i < p.inicio + p.texto.length) ?? palavras[0]
      return { ms: palavra?.de ?? 0, cena }
    })
    .sort((a, b) => a.ms - b.ms)
}

/** A abertura da boca do Pip no instante `ms`: de 0 (calado) a 1. */
export function bocaEm(ms: number, palavras: readonly PalavraDita[]): number {
  const palavra = palavras.find((p) => ms >= p.de && ms < p.ate)
  if (!palavra) return 0
  return Math.abs(Math.sin(((ms - palavra.de) / (palavra.ate - palavra.de)) * Math.PI * palavra.silabas))
}
