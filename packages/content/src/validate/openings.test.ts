import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  legalMoves,
  type Opening,
  type OpeningVariation,
  type Position,
  startPosition,
  startTraining,
  trainingReduce,
  trainingSideAt,
  trySan,
} from '@pawnly/core'
import { describe, expect, it } from 'vitest'
import { aulaDaVariacao } from '../../scripts/roteiro-abertura'
import { chaveDaFala } from '../../scripts/voz'
import { loadContent } from '../load'
import { ContentError } from '../types'
import { toOpeningList } from '../views'
import { OPENING_GOALS, openingGoals, openingWarnings, validateOpenings } from './openings'

type Node = [san: string, why: string]

const E4: Node = ['e4', 'O peão vai a e4 e ocupa o centro.']
const E5: Node = ['e5', 'As Pretas respondem com o peão em e5.']
const NF3: Node = ['Nf3', 'O cavalo salta para f3 e ataca e5.']
const NC6: Node = ['Nc6', 'O cavalo de c6 defende o peão de e5.']
const BC4: Node = ['Bc4', 'O bispo vai a c4 e mira f7.']
const TRUNK: Node[] = [E4, E5, NF3, NC6, BC4]

function variation(id: string, name: string, nodes: Node[], extra: Partial<OpeningVariation> = {}): OpeningVariation {
  return {
    id,
    name,
    weight: 1,
    tip: 'o caminho mais clássico',
    keyIdeas: ['Ocupar o centro', 'Desenvolver as peças'],
    reviewedBy: 'revisão automática',
    line: nodes.map(([san, why]) => ({ san, why, voz: chaveDaFala(why) })),
    aula: aulaDaVariacao('Abertura Italiana', { name, tip: 'o caminho mais clássico', keyIdeas: ['Ocupar o centro'] }),
    ...extra,
  }
}

const GIUOCO = variation('giuoco', 'Giuoco Piano', [
  ...TRUNK,
  ['Bc5', 'O bispo vai a c5 e mira f2.'],
  ['c3', 'O peão em c3 prepara o avanço no centro.'],
])
const DOIS = variation('dois-cavalos', 'Dois Cavalos', [
  ...TRUNK,
  ['Nf6', 'O cavalo vai a f6 e ataca e4.'],
  ['d3', 'O peão em d3 defende e4.'],
])

function opening(variations: OpeningVariation[], extra: Partial<Opening> = {}): Opening {
  return {
    id: 'italiana',
    name: 'Abertura Italiana',
    color: 'white',
    level: 'Iniciante',
    summary: 'Desenvolve rápido e mira f7.',
    variations,
    ...extra,
  }
}

/** Uma abertura com uma linha só, para as regras de lance e de texto. */
function single(nodes: Node[], extra: Partial<OpeningVariation> = {}): Opening {
  return opening([variation('linha', 'Linha', nodes, extra)])
}

function rules(...openings: Opening[]): string[] {
  return validateOpenings(openings).map((violation) => violation.rule)
}

function warnings(...openings: Opening[]): string[] {
  return openingWarnings(openings).map((warning) => warning.rule)
}

/** Joga a linha com a porta do core, sem passar pelo validador. */
function replay(line: OpeningVariation['line']) {
  let position: Position = startPosition()
  return line.map((node, index) => {
    const played = trySan(position, node.san)
    if (!played.ok) throw new Error(`lance ${index + 1} (${node.san}) ilegal`)
    const before = position
    position = played.pos
    return { node, index, move: played.move, before }
  })
}

describe('o conteúdo real das aberturas', () => {
  const { openings } = loadContent()
  const variations = openings.flatMap((item) => item.variations.map((line) => ({ opening: item, line })))

  it('OPN-09 nenhuma abertura do repositório quebra uma regra de conteúdo', () => {
    expect(validateOpenings(openings)).toEqual([])
  })

  it('OPN-09 todo lance de toda linha é legal em sequência desde a posição inicial, na escrita canônica', () => {
    expect(variations.length).toBeGreaterThan(0)
    for (const { opening: item, line } of variations) {
      let position: Position = startPosition()
      for (const [index, node] of line.line.entries()) {
        const played = trySan(position, node.san)
        if (!played.ok) throw new Error(`${item.id}/${line.id}#${index + 1}: ${node.san} é ilegal`)
        expect(played.move.san, `${item.id}/${line.id}#${index + 1}`).toBe(node.san)
        position = played.pos
      }
    }
  })

  it('OPN-04 todo lance da pessoa tem explicação de 1 a 280 caracteres, que cita o lance', () => {
    let count = 0
    for (const { opening: item, line } of variations) {
      for (const { node, index, move } of replay(line.line)) {
        if (trainingSideAt(item.color, index) !== 'you') continue
        const where = `${item.id}/${line.id}#${index + 1}`
        expect(node.why.trim().length, where).toBeGreaterThan(0)
        expect(node.why.length, where).toBeLessThanOrEqual(280)
        const text = node.why.toLowerCase()
        const names: Record<string, string> = { p: 'peão', n: 'cavalo', b: 'bispo', r: 'torre', q: 'dama', k: 'rei' }
        const cites = text.includes(move.to) || text.includes(names[move.piece] as string) || text.includes('roque')
        expect(cites, `${where}: ${node.why}`).toBe(true)
        count++
      }
    }
    expect(count).toBeGreaterThan(100)
  })

  it('OPN-06 todo lance da CPU tem explicação de 1 a 280 caracteres, que cita o lance', () => {
    let count = 0
    for (const { opening: item, line } of variations) {
      for (const { node, index, move } of replay(line.line)) {
        if (trainingSideAt(item.color, index) !== 'cpu') continue
        const where = `${item.id}/${line.id}#${index + 1}`
        expect(node.why.trim().length, where).toBeGreaterThan(0)
        expect(node.why.length, where).toBeLessThanOrEqual(280)
        const text = node.why.toLowerCase()
        const names: Record<string, string> = { p: 'peão', n: 'cavalo', b: 'bispo', r: 'torre', q: 'dama', k: 'rei' }
        const cites = text.includes(move.to) || text.includes(names[move.piece] as string) || text.includes('roque')
        expect(cites, `${where}: ${node.why}`).toBe(true)
        count++
      }
    }
    expect(count).toBeGreaterThan(100)
  })

  it('OPN-09 nenhuma explicação do repositório tem aviso de coerência com o lance ou com o nome da variação', () => {
    expect(openingWarnings(openings)).toEqual([])
  })

  it('N5 nenhuma explicação do repertório contradiz o lance mostrado nem o nome da variação, e uma contradição é apontada', () => {
    expect(openingWarnings(openings)).toEqual([])

    // planta no repertório de verdade uma explicação que fala de outra casa e de outra variação
    const planted = structuredClone(openings) as Opening[]
    const [first] = planted
    const [line, other] = first?.variations ?? []
    const node = line?.line[2]
    if (!node || !other) throw new Error('o repertório precisa de duas variações e três lances')
    node.why = `O cavalo vai a a3, como na variação ${other.name}.`
    expect(openingWarnings(planted).map((warning) => warning.rule)).toEqual(
      expect.arrayContaining(['why.wrong_square', 'why.other_variation']),
    )
  })

  it('OPN-09 toda variação diz quem revisou a linha com os textos', () => {
    for (const { opening: item, line } of variations) {
      expect(line.reviewedBy.trim(), `${item.id}/${line.id}`).not.toBe('')
    }
  })

  it('OPN-09 os textos usam a notação PT-BR: nenhum cita lance com N, Q ou K', () => {
    const english = /(?<![\p{L}\p{N}])[NQK][a-h]?[1-8]?x?[a-h][1-8](?![\p{L}\p{N}])/u
    for (const { opening: item, line } of variations) {
      for (const text of [line.tip, ...line.keyIdeas, ...line.line.map((node) => node.why)]) {
        expect(english.test(text), `${item.id}/${line.id}: ${text}`).toBe(false)
      }
    }
  })

  it('OPN-02 o repertório cumpre as metas: 6 aberturas ou mais, cada uma com 3 variações ou mais', () => {
    expect(openingGoals(openings)).toEqual([])
    expect(openings.length).toBeGreaterThanOrEqual(6)
    for (const item of openings) expect(item.variations.length, item.id).toBeGreaterThanOrEqual(3)
  })

  it('OPN-02 em toda abertura, a primeira diferença entre duas variações é um lance da CPU', () => {
    for (const item of openings) {
      for (const a of item.variations) {
        for (const b of item.variations) {
          if (a.id >= b.id) continue
          const split = a.line.findIndex((node, index) => node.san !== b.line[index]?.san)
          expect(split, `${item.id}: ${a.id} e ${b.id} não se separam`).toBeGreaterThanOrEqual(0)
          expect(split, `${item.id}: ${a.id} é o começo de ${b.id}`).toBeLessThan(b.line.length)
          expect(trainingSideAt(item.color, split), `${item.id}: ${a.id} e ${b.id} no lance ${split + 1}`).toBe('cpu')
        }
      }
    }
  })

  it('OPN-01 a lista servida traz, de cada abertura, o nome, a cor a treinar, o nível e as variações', () => {
    const list = toOpeningList({ trail: { levels: [] }, lessons: {}, openings, puzzles: [] }).openings
    expect(list.map((item) => item.id)).toEqual(openings.map((item) => item.id))
    for (const [index, item] of list.entries()) {
      const source = openings[index] as Opening
      expect(item.name.trim()).not.toBe('')
      expect(['white', 'black']).toContain(item.color)
      expect(item.level.trim()).not.toBe('')
      expect(item.variations).toEqual(source.variations.map((line) => ({ id: line.id, name: line.name })))
    }
    expect(new Set(list.map((item) => item.name)).size).toBe(list.length)
  })

  it('OPN-03 em cada abertura, cada variação tem um nome só dela', () => {
    for (const item of openings) {
      const names = item.variations.map((line) => line.name.toLowerCase())
      expect(new Set(names).size, item.id).toBe(names.length)
      for (const line of item.variations) expect(line.name.trim(), `${item.id}/${line.id}`).not.toBe('')
    }
  })

  it('MAS-05 toda variação diz o que tem de especial numa frase só, de até 80 caracteres', () => {
    for (const { opening: item, line } of variations) {
      const where = `${item.id}/${line.id}`
      expect(line.tip.trim().length, where).toBeGreaterThan(0)
      expect(line.tip.length, where).toBeLessThanOrEqual(80)
      expect(line.tip, where).not.toMatch(/[.!?]/)
    }
  })

  it('OPN-07 toda variação tem de 2 a 4 ideias-chave para o resumo', () => {
    for (const { opening: item, line } of variations) {
      expect(line.keyIdeas.length, `${item.id}/${line.id}`).toBeGreaterThanOrEqual(2)
      expect(line.keyIdeas.length, `${item.id}/${line.id}`).toBeLessThanOrEqual(4)
      for (const idea of line.keyIdeas) expect(idea.trim(), `${item.id}/${line.id}`).not.toBe('')
    }
  })

  it('OPN-05 em toda linha, todo lance legal fora do livro leva a off_book com o lance do livro e o porquê', () => {
    let tried = 0
    for (const { opening: item, line } of variations) {
      let state = startTraining(item.color, line)
      if (!state) throw new Error(`${item.id}/${line.id} não vira treino`)
      while (state.status !== 'done') {
        if (state.status === 'cpu_turn') {
          state = trainingReduce(state, { type: 'cpu' })
          continue
        }
        const book = state.moves[state.ply]
        const node = line.line[state.ply]
        for (const other of legalMoves(state.positions[state.ply] as Position)) {
          if (other.uci === book?.uci) continue
          const off = trainingReduce(state, { type: 'move', uci: other.uci })
          expect(off.status, `${item.id}/${line.id}: ${other.san}`).toBe('off_book')
          expect(off.offBook?.book).toBe(node)
          expect(off.offBook?.book.why.trim()).not.toBe('')
          // fora do livro a CPU não joga
          expect(trainingReduce(off, { type: 'cpu' })).toBe(off)
          tried++
        }
        state = trainingReduce(state, { type: 'move', uci: book?.uci ?? '' })
      }
      expect(state.outcome, `${item.id}/${line.id}`).toBe('completed')
    }
    expect(tried).toBeGreaterThan(1000)
  })
})

describe('validateOpenings: as regras de conteúdo', () => {
  it('OPN-09 aceita uma abertura bem formada, sem violação nem aviso', () => {
    expect(validateOpenings([opening([GIUOCO, DOIS])])).toEqual([])
    expect(openingWarnings([opening([GIUOCO, DOIS])])).toEqual([])
    expect(validateOpenings([])).toEqual([])
  })

  it('OPN-09 recusa lance ilegal na sequência e diz qual é', () => {
    expect(validateOpenings([single([E4, E5, ['Nf6', 'O cavalo vai a f6.']])])).toEqual([
      { where: 'italiana/linha#3', rule: 'line.illegal_move', message: expect.stringContaining('2.Nf6') },
    ])
    // um lance que seria legal em outra ordem também é recusado
    expect(rules(single([E4, NF3]))).toEqual(['line.illegal_move'])
  })

  it('OPN-09 recusa lance fora da escrita canônica', () => {
    expect(validateOpenings([single([['e4!', 'O peão vai a e4 e ocupa o centro.'], E5])])).toEqual([
      { where: 'italiana/linha#1', rule: 'line.san_not_canonical', message: expect.stringContaining('e4') },
    ])
    // xeque sem a marca
    const check: Node[] = [
      E4,
      ['d5', 'O peão vai a d5.'],
      ['Bb5', 'O bispo vai a b5 e dá xeque.'],
      ['c6', 'O peão em c6 bloqueia.'],
    ]
    expect(rules(single(check))).toEqual(['line.san_not_canonical'])
  })

  it('OPN-04 recusa explicação com mais de 280 caracteres e aceita a de 280', () => {
    const base = 'O peão vai a e4. '
    expect(rules(single([['e4', base + 'x'.repeat(280 - base.length)], E5]))).toEqual([])
    expect(rules(single([['e4', base + 'x'.repeat(281 - base.length)], E5]))).toEqual(['why.long'])
  })

  it('OPN-06 recusa lance sem explicação', () => {
    expect(rules(single([E4, ['e5', '   ']]))).toEqual(['why.empty', 'why.no_reference'])
  })

  it('OPN-09 recusa explicação que não cita a casa de destino, a peça movida nem o roque', () => {
    expect(validateOpenings([single([['e4', 'Ocupa o centro e abre linhas.'], E5])])).toEqual([
      { where: 'italiana/linha#1', rule: 'why.no_reference', message: expect.stringContaining('1.e4') },
    ])
    // falar de outra peça e de outra casa não serve
    expect(rules(single([E4, E5, ['Nf3', 'O bispo de f1 ganha a casa c4.']]))).toEqual(['why.no_reference'])
    // basta a casa, ou basta a peça
    expect(rules(single([['e4', 'Ocupa e4 e abre linhas.'], E5]))).toEqual([])
    expect(rules(single([['e4', 'O peão ocupa o centro.'], E5]))).toEqual([])
    // no roque, vale citar o roque
    const castle: Node[] = [...TRUNK, ['Bc5', 'O bispo vai a c5.'], ['O-O', 'Roque pequeno: segurança antes de tudo.']]
    expect(rules(single(castle))).toEqual([])
    expect(rules(single([...castle.slice(0, 6), ['O-O', 'Segurança antes de tudo.']]))).toEqual(['why.no_reference'])
  })

  it('OPN-09 recusa texto com notação inglesa', () => {
    expect(rules(single([E4, E5, ['Nf3', 'O cavalo vai a f3; melhor que Nc3.']]))).toEqual(['text.english_notation'])
    expect(rules(single([E4, E5], { keyIdeas: ['Preparar Qe2', 'Rocar cedo'] }))).toEqual(['text.english_notation'])
    expect(rules(single([E4, E5], { tip: 'prepara Kf1' }))).toEqual(['text.english_notation'])
    // a notação PT-BR passa
    expect(rules(single([E4, E5, ['Nf3', 'O cavalo vai a f3; melhor que Cc3.']]))).toEqual([])
  })

  it('OPN-09 recusa texto com culpa, ameaça ou urgência', () => {
    expect(rules(single([['e4', 'O peão vai a e4. Corra, não perca tempo!'], E5]))).toEqual(['text.tone'])
  })

  it('OPN-09 recusa variação sem revisor', () => {
    expect(rules(single([E4, E5], { reviewedBy: '  ' }))).toEqual(['variation.reviewed_by'])
  })

  it('OPN-03 recusa nomes e ids repetidos entre as variações de uma abertura', () => {
    const sameName = variation(
      'outra',
      'giuoco piano',
      DOIS.line.map((node) => [node.san, node.why] as Node),
    )
    expect(rules(opening([GIUOCO, sameName]))).toEqual(['variation.duplicate_name'])
    const sameId = variation(
      'giuoco',
      'Dois Cavalos',
      DOIS.line.map((node) => [node.san, node.why] as Node),
    )
    expect(rules(opening([GIUOCO, sameId]))).toEqual(['variation.duplicate_id'])
  })

  it('OPN-01 recusa aberturas com o mesmo id ou o mesmo nome', () => {
    expect(rules(opening([GIUOCO]), opening([GIUOCO], { name: 'Outra' }))).toEqual(['opening.duplicate_id'])
    expect(rules(opening([GIUOCO]), opening([GIUOCO], { id: 'outra' }))).toEqual(['opening.duplicate_name'])
  })

  it('OPN-02 recusa variações que se separam num lance da pessoa', () => {
    // de Brancas: as duas linhas se separam no terceiro lance branco
    const bispo = variation('bispo', 'Abertura do Bispo', [E4, E5, ['Bc4', 'O bispo vai a c4 e mira f7.']])
    const cavalo = variation('cavalo', 'Cavalo do Rei', [E4, E5, NF3])
    expect(validateOpenings([opening([bispo, cavalo])])).toEqual([
      { where: 'italiana/bispo+cavalo', rule: 'variation.person_diverges', message: expect.stringContaining('2.Bc4') },
    ])
    // de Pretas: quem não pode variar é o lance preto
    const c5 = variation('c5', 'Siciliana', [E4, ['c5', 'O peão vai a c5.']])
    const e5 = variation('e5', 'Aberta', [E4, E5])
    expect(rules(opening([c5, e5], { color: 'black' }))).toEqual(['variation.person_diverges'])
    // a mesma separação é certa quando o lance é da CPU
    expect(rules(opening([c5, e5], { color: 'white' }))).toEqual([])
    expect(rules(opening([bispo, cavalo], { color: 'black' }))).toEqual([])
  })

  it('OPN-02 recusa variação igual a outra ou que é só o começo de outra', () => {
    const copy = variation(
      'copia',
      'Cópia',
      GIUOCO.line.map((node) => [node.san, node.why] as Node),
    )
    expect(rules(opening([GIUOCO, copy]))).toEqual(['variation.no_divergence'])
    const prefix = variation('curta', 'Curta', TRUNK)
    expect(rules(opening([GIUOCO, prefix]))).toEqual(['variation.no_divergence'])
  })

  it('OPN-02 recusa peso que não é maior que zero', () => {
    expect(rules(single([E4, E5], { weight: 0 }))).toEqual(['variation.weight'])
    expect(rules(single([E4, E5], { weight: -2 }))).toEqual(['variation.weight'])
    expect(rules(single([E4, E5], { weight: Number.NaN }))).toEqual(['variation.weight'])
    expect(rules(single([E4, E5], { weight: 0.5 }))).toEqual([])
  })

  it('MAS-05 recusa o texto do que a variação tem de especial quando é longo, vazio ou mais de uma frase', () => {
    expect(rules(single([E4, E5], { tip: 'x'.repeat(80) }))).toEqual([])
    expect(rules(single([E4, E5], { tip: 'x'.repeat(81) }))).toEqual(['variation.tip_length'])
    expect(rules(single([E4, E5], { tip: ' ' }))).toEqual(['variation.tip_length'])
    expect(rules(single([E4, E5], { tip: 'o caminho clássico. Muito jogado' }))).toEqual(['variation.tip_sentence'])
  })

  it('OPN-07 recusa variação com menos de 2 ou mais de 4 ideias-chave, ou com ideia vazia', () => {
    expect(rules(single([E4, E5], { keyIdeas: ['Uma só'] }))).toEqual(['variation.key_ideas'])
    expect(rules(single([E4, E5], { keyIdeas: ['a', 'b', 'c', 'd', 'e'] }))).toEqual(['variation.key_ideas'])
    expect(rules(single([E4, E5], { keyIdeas: ['a', 'b', 'c', 'd'] }))).toEqual([])
    expect(rules(single([E4, E5], { keyIdeas: ['a', ' '] }))).toEqual(['variation.key_ideas'])
  })
})

describe('openingWarnings: coerência entre a explicação e o lance', () => {
  it('OPN-09 avisa quando a explicação começa por uma peça que não é a movida', () => {
    expect(openingWarnings([single([E4, E5, ['Nf3', 'O bispo sai e o cavalo vai a f3.']])])).toEqual([
      { where: 'italiana/linha#3', rule: 'why.subject_piece', message: expect.stringContaining('bispo') },
    ])
    // no roque, tanto o rei quanto a torre são a peça movida
    const castle: Node[] = [...TRUNK, ['Bc5', 'O bispo vai a c5.'], ['O-O', 'O rei fica seguro com o roque.']]
    expect(warnings(single(castle))).toEqual([])
  })

  it('OPN-09 avisa quando a explicação leva a peça a uma casa que não é a de destino', () => {
    expect(openingWarnings([single([E4, E5, ['Nf3', 'O cavalo vai a c3 e ataca e5.']])])).toEqual([
      { where: 'italiana/linha#3', rule: 'why.wrong_square', message: expect.stringContaining('f3') },
    ])
    expect(warnings(single([E4, E5, NF3, NC6, ['Bc4', 'O bispo recua para b3.']]))).toEqual(['why.wrong_square'])
  })

  it('OPN-09 avisa quando a explicação fala em captura num lance que não captura, ou em outra casa', () => {
    expect(warnings(single([E4, E5, ['Nf3', 'O cavalo captura em f3.']]))).toEqual(['why.not_a_capture'])
    const capture: Node[] = [E4, ['d5', 'O peão vai a d5.'], ['exd5', 'O peão captura em e5.']]
    expect(warnings(single(capture))).toEqual(['why.wrong_square'])
    expect(warnings(single([...capture.slice(0, 2), ['exd5', 'O peão captura em d5.']]))).toEqual([])
  })

  it('OPN-09 avisa quando a explicação cita um lance que não é possível ali nem está no repertório', () => {
    expect(openingWarnings([single([E4, E5, ['Nf3', 'O cavalo vai a f3 e prepara Dh7.']])])).toEqual([
      { where: 'italiana/linha#3', rule: 'why.unknown_move', message: expect.stringContaining('Dh7') },
    ])
    // um lance possível na posição, ou que está na linha, pode ser citado
    expect(warnings(single([E4, E5, ['Nf3', 'O cavalo vai a f3, melhor que Ce2, e prepara Bc4.'], NC6, BC4]))).toEqual(
      [],
    )
  })

  it('OPN-09 avisa quando a explicação cita o nome de outra variação da mesma abertura', () => {
    const wrong = variation('dois-cavalos', 'Dois Cavalos', [
      ...TRUNK,
      ['Nf6', 'O cavalo vai a f6. É o lance do Giuoco Piano.'],
      ['d3', 'O peão em d3 defende e4.'],
    ])
    expect(openingWarnings([opening([GIUOCO, wrong])])).toEqual([
      {
        where: 'italiana/dois-cavalos#6',
        rule: 'why.other_variation',
        message: expect.stringContaining('Giuoco Piano'),
      },
    ])
    // a palavra comum, em minúscula, não é o nome da variação
    const troca = variation('troca', 'Troca', [E4, E5, NF3, ['Nf6', 'O cavalo vai a f6.']])
    const calma = variation('calma', 'Calma', [E4, E5, NF3, ['Nc6', 'O cavalo de c6 defende e5, em troca de tempo.']])
    expect(warnings(opening([troca, calma]))).toEqual([])
  })

  it('OPN-09 avisa quando dois lances da linha têm a mesma explicação', () => {
    const same = 'O peão ocupa o centro, em e4 ou em e5.'
    expect(
      warnings(
        single([
          ['e4', same],
          ['e5', same],
        ]),
      ),
    ).toEqual(['why.repeated'])
  })

  it('OPN-07 avisa quando a ideia-chave cita um lance que a linha não tem', () => {
    expect(warnings(single([E4, E5, NF3], { keyIdeas: ['Cf3 ataca e5', 'Depois vem Bb5'] }))).toEqual([
      'key_idea.unknown_move',
    ])
    expect(warnings(single([E4, E5, NF3], { keyIdeas: ['Cf3 ataca e5', 'Ocupar o centro'] }))).toEqual([])
  })
})

describe('openingGoals: as metas da v1', () => {
  it('OPN-02 cobra 6 aberturas, 3 variações em cada e linhas de 6 a 12 lances da pessoa', () => {
    expect(OPENING_GOALS).toMatchObject({ openings: 6, variations: 3 })
    expect(openingGoals([opening([GIUOCO, DOIS])]).map((goal) => goal.rule)).toEqual([
      'goal.openings',
      'goal.variations',
      'goal.line_length',
      'goal.line_length',
    ])
  })
})

describe('loadContent: abertura inválida não carrega', () => {
  function writeContent(file: unknown): string {
    const dir = mkdtempSync(join(tmpdir(), 'pawnly-openings-'))
    mkdirSync(join(dir, 'openings'))
    writeFileSync(join(dir, 'trail.json'), JSON.stringify({ levels: [] }))
    writeFileSync(join(dir, 'openings', '01-italiana.json'), JSON.stringify(file))
    return dir
  }

  it('OPN-09 uma abertura válida carrega, e uma com lance ilegal ou explicação sem o lance não chega à tela', () => {
    expect(loadContent(writeContent(opening([GIUOCO, DOIS]))).openings).toEqual([opening([GIUOCO, DOIS])])

    for (const [broken, rule] of [
      [single([E4, E5, ['Nf6', 'O cavalo vai a f6.']]), 'line.illegal_move'],
      [single([['e4', 'Ocupa o centro e abre linhas.'], E5]), 'why.no_reference'],
    ] as const) {
      let thrown: unknown
      try {
        loadContent(writeContent(broken))
      } catch (error) {
        thrown = error
      }
      expect(thrown).toBeInstanceOf(ContentError)
      expect((thrown as ContentError).violations.map((violation) => violation.rule)).toEqual([rule])
    }
  })
})
