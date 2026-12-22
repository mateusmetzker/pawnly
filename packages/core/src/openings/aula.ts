/**
 * O roteiro da aula de uma variação, montado a partir da linha: a fala de abertura, uma fala por
 * lance (o `why`) e uma por ideia-chave. O app tem o espelho em `apps/mobile/lib/rules`.
 */
import { startPosition, trySan } from '../chess/position'
import type { Fala, OpeningVariation } from '../contract/content'
import type { Color } from '../contract/primitives'

export interface PassoDaAula {
  tipo: 'abre' | 'lance' | 'ideia'
  fala: Fala
  /** A posição na tela enquanto a fala é dita (depois do lance, num passo de lance). */
  fen: string
  /** O lance do passo, em UCI: a seta vai da origem ao destino dele. */
  seta: string | null
  /** O último lance jogado no tabuleiro, em UCI. */
  ultimo: string | null
  /** Quantos lances da linha já estão no tabuleiro. */
  lances: number
  /** A casa onde o Pip fica, sem tapar peça nem a seta. */
  pip: string
}

const LUGARES = ['b3', 'g3', 'b6', 'g6', 'a2', 'h2', 'c4', 'f4', 'a5', 'h5', 'a3', 'h3']

/** As casas ocupadas num FEN. */
function ocupadas(fen: string): Set<string> {
  const casas = new Set<string>()
  const fileiras = (fen.split(' ')[0] as string).split('/')
  for (const [i, fileira] of fileiras.entries()) {
    let coluna = 0
    for (const letra of fileira) {
      if (/\d/.test(letra)) coluna += Number(letra)
      else casas.add(`${'abcdefgh'[coluna++]}${8 - i}`)
    }
  }
  return casas
}

/** O Pip ocupa a casa dele e a de cima na tela: de Pretas, a fileira de cima é a de número menor. */
function lugarDoPip(fen: string, seta: string | null, color: Color): string {
  const acima = color === 'white' ? 1 : -1
  const cheias = ocupadas(fen)
  if (seta) cheias.add(seta.slice(0, 2)).add(seta.slice(2, 4))
  return LUGARES.find((casa) => !cheias.has(casa) && !cheias.has(`${casa[0]}${Number(casa[1]) + acima}`)) ?? 'h4'
}

/** `null` quando a linha tem um lance ilegal: sem aula, como sem treino. */
export function montarAulaDeAbertura(variation: OpeningVariation, color: Color = 'white'): PassoDaAula[] | null {
  let position = startPosition()
  const passos: PassoDaAula[] = []
  const passo = (tipo: PassoDaAula['tipo'], fala: Fala, seta: string | null, ultimo: string | null, lances: number) =>
    passos.push({ tipo, fala, fen: position.fen, seta, ultimo, lances, pip: lugarDoPip(position.fen, seta, color) })

  passo('abre', variation.aula.abre, null, null, 0)
  let ultimo: string | null = null
  for (const [i, node] of variation.line.entries()) {
    const feito = trySan(position, node.san)
    if (!feito.ok) return null
    position = feito.pos
    ultimo = feito.move.uci
    passo('lance', { texto: node.why, voz: node.voz, cenas: [] }, ultimo, ultimo, i + 1)
  }
  for (const ideia of variation.aula.ideias) passo('ideia', ideia, null, ultimo, variation.line.length)
  return passos
}
