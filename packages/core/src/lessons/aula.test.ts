import { describe, expect, it } from 'vitest'
import { bocaEm, cenasNoTempo, fimDaFala, palavrasDaFala } from './aula'

const fala = {
  texto: 'O peão anda. Esta é a casa e2.',
  voz: '000000000000',
  cenas: [
    { em: 'casa', casas: ['e2'] },
    { em: 'peão', aponta: 'e2' },
  ],
}

describe('relógio da fala', () => {
  it('AUL-05 sem marcas do áudio os tempos crescem, com pausa maior no ponto', () => {
    const palavras = palavrasDaFala(fala.texto)
    expect(palavras.map((p) => p.texto)).toEqual(['O', 'peão', 'anda.', 'Esta', 'é', 'a', 'casa', 'e2.'])
    for (let i = 1; i < palavras.length; i++) expect(palavras[i]?.de).toBeGreaterThan(palavras[i - 1]?.ate ?? 0)
    expect((palavras[3]?.de ?? 0) - (palavras[2]?.ate ?? 0)).toBe(420)
    expect(fimDaFala(palavras)).toBe((palavras.at(-1)?.ate ?? 0) + 500)
  })

  it('AUL-06 com as marcas, a cena dispara quando a voz chega à palavra dela', () => {
    const palavras = palavrasDaFala(fala.texto, [
      [0, 100, 0],
      [100, 400, 2],
      [900, 1200, 24],
    ])
    expect(cenasNoTempo(fala, palavras).map((c) => [c.ms, c.cena.em])).toEqual([
      [100, 'peão'],
      [900, 'casa'],
    ])
  })

  it('AUL-07 a boca abre só enquanto uma palavra está sendo dita', () => {
    const palavras = palavrasDaFala('casa', [[100, 500, 0]])
    expect(bocaEm(50, palavras)).toBe(0)
    expect(bocaEm(200, palavras)).toBeGreaterThan(0.5)
    expect(bocaEm(600, palavras)).toBe(0)
  })
})
