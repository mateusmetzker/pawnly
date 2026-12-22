/**
 * O roteiro de um passo, escrito a partir do texto e da posição reais da lição: cada casa ou peça
 * citada acende quando a voz chega nela, e o lance só é demonstrado quando o próprio enunciado diz
 * para onde ir.
 */
import type { AulaPasso, Cena, Fala, LessonStep } from '@pawnly/core'
import { Chess, type Square } from 'chess.js'
import { chaveDaFala, VOZES, type Voz } from './voz'

const PECAS: Record<string, string> = {
  peão: 'p',
  peões: 'p',
  cavalo: 'n',
  bispo: 'b',
  torre: 'r',
  torres: 'r',
  dama: 'q',
  rei: 'k',
}
const LUGARES = ['b3', 'g3', 'b6', 'g6', 'a2', 'h2', 'c4', 'f4', 'a5', 'h5', 'a3', 'h3']

interface Palavra {
  limpa: string
  inicio: number
}

function palavras(texto: string): Palavra[] {
  return [...texto.matchAll(/[\p{L}\p{N}]+/gu)].map((m) => ({ limpa: m[0].toLowerCase(), inicio: m.index }))
}

/** O menor trecho que começa na palavra e aparece ali pela primeira vez. */
function ancora(texto: string, inicio: number): string {
  let fim = inicio + (/^[\p{L}\p{N}]+/u.exec(texto.slice(inicio))?.[0].length ?? 1)
  while (fim < texto.length && texto.indexOf(texto.slice(inicio, fim)) !== inicio) fim++
  return texto.slice(inicio, fim)
}

function casasDe(jogo: Chess, tipo: string, cor: string): string[] {
  return jogo
    .board()
    .flat()
    .filter((p) => p?.type === tipo && p.color === cor)
    .map((p) => p?.square as string)
}

function lugarDoPip(jogo: Chess, ocupadas: string[]): string {
  const livre = (casa: string) => {
    const acima = `${casa[0]}${Number(casa[1]) + 1}`
    return [casa, acima].every((c) => !jogo.get(c as Square) && !ocupadas.includes(c))
  }
  return LUGARES.find(livre) ?? 'h4'
}

function fala(texto: string, cenas: Cena[], voz: Voz = VOZES.aulas): Fala {
  return { texto, voz: chaveDaFala(texto, voz), cenas: cenas.slice(0, 12) }
}

export function roteiroDoPasso(passo: LessonStep, abreALicao: boolean): AulaPasso {
  const jogo = new Chess(passo.fen)
  const vez = jogo.turn()
  const lance = passo.expected[0] as string
  const de = lance.slice(0, 2)
  const para = lance.slice(2, 4)
  const frases = passo.instruction.split(/(?<=[.!?])\s+/)
  const pedido = frases.length > 1 ? (frases.at(-1) as string) : 'Agora é você.'
  const explicacao = frases.length > 1 ? frases.slice(0, -1).join(' ') : passo.instruction
  const entrega = new RegExp(`\\b${para}\\b`).test(passo.instruction)

  const cenas: Cena[] = []
  const vistas = new Set<string>()
  const lista = palavras(explicacao)
  for (const [i, { limpa, inicio }] of lista.entries()) {
    const em = ancora(explicacao, inicio)
    const depois = lista[i + 1]?.limpa ?? ''
    const antes = lista[i - 1]?.limpa ?? ''
    const tipo = PECAS[limpa]
    if (/^[a-h][1-8]$/.test(limpa)) {
      cenas.push({ em, casas: [limpa], aponta: limpa, nome: limpa })
    } else if (tipo) {
      const cor = /^pret/.test(depois) ? 'b' : /^branc/.test(depois) ? 'w' : vez
      const casas = casasDe(jogo, tipo, cor)
      if (casas.length > 0 && casas.length <= 8 && !vistas.has(tipo + cor)) {
        vistas.add(tipo + cor)
        cenas.push({ em, casas, aponta: casas[0] })
      }
    } else if (/^diagona/.test(limpa) && entrega) {
      cenas.push({ em, seta: lance.slice(0, 4), casas: [para], aponta: para })
    } else if (limpa === 'xeque') {
      const rei = casasDe(jogo, 'k', vez === 'w' ? 'b' : 'w')
      if (!vistas.has('xeque')) cenas.push({ em, casas: rei, aponta: rei[0], humor: 'pensando' })
      vistas.add('xeque')
    } else if (limpa === 'coluna' && /^[a-h]$/.test(depois)) {
      cenas.push({ em, coluna: depois })
    } else if (limpa === 'fileira') {
      const fileira = /^[1-8]$/.test(depois) ? depois : antes === 'última' ? (vez === 'w' ? '8' : '1') : null
      if (fileira) cenas.push({ em, fileira })
    }
  }
  const primeira: Cena = {
    em: ancora(explicacao, 0),
    pip: lugarDoPip(jogo, [de, para]),
    ...(abreALicao ? { humor: 'aceno' as const } : {}),
  }
  const inicial = cenas[0]?.em === primeira.em ? { ...(cenas.shift() as Cena), ...primeira } : primeira
  const roteiro: Cena[] = [inicial, ...cenas].slice(0, entrega ? 11 : 12)
  const fim = lista.at(-1)
  if (entrega && fim) {
    const em = ancora(explicacao, fim.inicio)
    const demonstra: Cena = {
      em,
      mover: lance.slice(0, 4),
      aponta: para,
      ...(lance.length === 5 ? { vira: `${para}${lance[4]?.toUpperCase()}` } : {}),
    }
    const ultima = roteiro.at(-1)
    if (ultima?.em === em) roteiro[roteiro.length - 1] = { ...ultima, ...demonstra }
    else roteiro.push(demonstra)
  }

  const peca = jogo.get(de as Square)?.type
  const doPedido: Cena[] = []
  for (const { limpa, inicio } of palavras(pedido)) {
    if (doPedido.length > 0) break
    if (limpa === de || PECAS[limpa] === peca) doPedido.push({ em: ancora(pedido, inicio), casas: [de], aponta: de })
  }

  return {
    explica: [fala(explicacao, roteiro)],
    vez: fala(pedido, doPedido, VOZES.pip),
    dica: fala(
      passo.hint,
      [{ em: ancora(passo.hint, 0), casas: [de, para], seta: lance.slice(0, 4), aponta: para }],
      VOZES.pip,
    ),
    acerto: fala(passo.success, [{ em: ancora(passo.success, 0), humor: 'festa' }], VOZES.pip),
  }
}
