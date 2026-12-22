import { describe, expect, it } from 'vitest'
import type { OpeningVariation } from '../contract/content'
import { montarAulaDeAbertura } from './aula'
import paridade from './paridade.json'

const fala = (texto: string, voz: string) => ({ texto, voz, cenas: [] })

const VARIACAO = paridade.aula.variacao as OpeningVariation

describe('roteiro da aula de abertura', () => {
  it('AB-03 abre na posição inicial, um passo por lance com o porquê, o FEN e a seta, e depois as ideias', () => {
    const passos = montarAulaDeAbertura(VARIACAO)
    expect(passos).toHaveLength(1 + 3 + 2)
    expect(passos?.[0]).toMatchObject({ tipo: 'abre', fala: VARIACAO.aula.abre, seta: null, lances: 0 })
    expect(passos?.[0]?.fen).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')
    expect(passos?.[1]).toMatchObject({
      tipo: 'lance',
      fala: fala('O peão vai a e4.', '000000000002'),
      fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
      seta: 'e2e4',
      lances: 1,
    })
    expect(passos?.[3]).toMatchObject({ tipo: 'lance', seta: 'g1f3', lances: 3 })
    expect(passos?.slice(4).map((p) => [p.tipo, p.fala.texto, p.seta, p.fen])).toEqual([
      ['ideia', 'Primeira ideia.', null, passos?.[3]?.fen],
      ['ideia', 'Segunda ideia.', null, passos?.[3]?.fen],
    ])
  })

  it('AB-17 o roteiro é o dos casos de paridade que o app também roda', () => {
    const passos = montarAulaDeAbertura(VARIACAO) ?? []
    expect(
      passos.map((p) => ({ tipo: p.tipo, texto: p.fala.texto, seta: p.seta, lances: p.lances, pip: p.pip })),
    ).toEqual(paridade.aula.passos)
  })

  it('AB-03 o Pip não tapa peça nem a seta, também com o tabuleiro virado para as Pretas', () => {
    for (const color of ['white', 'black'] as const) {
      for (const passo of montarAulaDeAbertura(VARIACAO, color) ?? []) {
        const acima = `${passo.pip[0]}${Number(passo.pip[1]) + (color === 'white' ? 1 : -1)}`
        for (const casa of [passo.pip, acima]) {
          expect(passo.seta?.slice(2, 4), `${color} ${passo.lances}`).not.toBe(casa)
        }
      }
    }
    // de Pretas, a casa de cima de b3 é b2, que tem um peão no começo
    expect(montarAulaDeAbertura(VARIACAO, 'black')?.[0]?.pip).not.toBe('b3')
    expect(montarAulaDeAbertura(VARIACAO, 'white')?.[0]?.pip).toBe('b3')
  })

  it('AB-17 o lugar do Pip e a posição, de Pretas e com b3 ocupada, são os dos casos de paridade', () => {
    expect(paridade.aula.outros).toHaveLength(2)
    for (const caso of paridade.aula.outros) {
      const passos = montarAulaDeAbertura(caso.variacao as OpeningVariation, caso.cor as 'white' | 'black') ?? []
      expect(
        passos.map((p) => ({ pip: p.pip, posicao: p.fen.split(' ')[0] })),
        caso.nome,
      ).toEqual(caso.passos)
    }
  })

  it('AB-03 linha com lance ilegal não tem aula', () => {
    const quebrada = { ...VARIACAO, line: [{ san: 'e5', why: 'x', voz: '000000000009' }] }
    expect(montarAulaDeAbertura(quebrada)).toBeNull()
  })
})
