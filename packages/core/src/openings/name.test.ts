import { describe, expect, it } from 'vitest'
import { startPosition, trySan } from '../chess/position'
import type { Opening } from '../contract/content'
import { indiceDeAberturas, nomeNaPartida } from './name'
import paridade from './paridade.json'

const OPENINGS = paridade.nome.aberturas as unknown as Opening[]
const indice = indiceDeAberturas(OPENINGS)

function fens(lances: string): string[] {
  let position = startPosition()
  return lances
    .split(' ')
    .filter(Boolean)
    .map((san) => {
      const feito = trySan(position, san)
      if (!feito.ok) throw new Error(`${san} ilegal em ${lances}`)
      position = feito.pos
      return position.fen
    })
}

const nome = (lances: string, color: 'white' | 'black') => {
  const achado = nomeNaPartida(indice, fens(lances), color)
  return achado ? [achado.name, achado.variation?.name ?? null] : null
}

describe('nome da abertura', () => {
  it('AB-25 o da única abertura que contém a posição; a cor da pessoa desempata', () => {
    expect(nome('e4 c5', 'white')).toEqual(['Contra a Siciliana', 'Resposta d5'])
    expect(nome('e4 c5', 'black')).toEqual(['Defesa Siciliana', 'Aberta'])
    expect(nome('e4 e5 Nf3', 'white')).toBeNull()
    expect(nome('e4 e5 Nf3', 'black')).toBeNull()
    expect(nome('e4', 'white')).toBeNull()
    expect(nome('', 'white')).toBeNull()
    expect(nome('e4 e5 Nf3 Nc6 Bc4', 'white')).toEqual(['Abertura Italiana', null])
    expect(nome('e4 e5 Nf3 Nc6 Bc4 Bc5', 'white')).toEqual(['Abertura Italiana', 'Giuoco Piano'])
    // sem abertura da cor da pessoa, vale a única que há
    expect(nome('e4 e5 Nf3 Nc6 Bc4', 'black')).toEqual(['Abertura Italiana', null])
  })

  it('AB-26 a mesma posição por outra ordem de lances tem o mesmo nome', () => {
    expect(nome('Nf3 Nc6 e4 e5 Bc4 Bc5', 'white')).toEqual(['Abertura Italiana', 'Giuoco Piano'])
  })

  it('AB-27 fora das linhas fica o último nome', () => {
    expect(nome('e4 e5 Nf3 Nc6 Bc4 Bc5 a3 a6 h3', 'white')).toEqual(['Abertura Italiana', 'Giuoco Piano'])
  })

  it('AB-28 os casos de paridade que o app também roda', () => {
    for (const caso of paridade.nome.casos) {
      expect(nome(caso.lances, caso.cor as 'white' | 'black'), `${caso.cor}: ${caso.lances}`).toEqual(caso.nome)
    }
    expect(paridade.nome.casos.length).toBeGreaterThanOrEqual(10)
  })
})
