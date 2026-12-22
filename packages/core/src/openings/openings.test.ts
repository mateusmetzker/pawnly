import { describe, expect, it } from 'vitest'
import { legalMoves, type Position } from '../chess/position'
import type { OpeningVariation } from '../contract/content'
import { seededRng } from '../random'
import { pickVariation } from './pick'
import { suggestOpening } from './suggest'
import {
  lastPlayedBy,
  startTraining,
  type TrainingAction,
  type TrainingState,
  trainingBoard,
  trainingReduce,
  trainingSideAt,
} from './train'

const VOZ = '000000000000'

function variation(id: string, sans: string[], weight = 1): OpeningVariation {
  return {
    id,
    name: `Variação ${id}`,
    weight,
    tip: 'uma linha de teste',
    keyIdeas: ['Ocupar o centro', 'Desenvolver as peças'],
    reviewedBy: 'teste',
    line: sans.map((san, index) => ({ san, why: `Explicação ${index + 1} de ${id}: ${san}.`, voz: VOZ })),
    aula: { abre: { texto: 'Veja a linha.', voz: VOZ, cenas: [] }, ideias: [{ texto: 'Ideia.', voz: VOZ, cenas: [] }] },
  }
}

// Italiana, Giuoco Piano: a pessoa joga de Brancas e a linha termina num lance dela.
const GIUOCO = variation('giuoco', ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3'])
// Siciliana: a pessoa joga de Pretas, a CPU abre e a linha termina num lance da CPU.
const SICILIANA = variation('siciliana', ['e4', 'c5', 'Nf3', 'd6', 'd4'])

function start(color: 'white' | 'black', line: OpeningVariation): TrainingState {
  const state = startTraining(color, line)
  if (!state) throw new Error('a linha de teste não é legal')
  return state
}

function run(state: TrainingState, ...actions: TrainingAction[]): TrainingState {
  return actions.reduce(trainingReduce, state)
}

const move = (uci: string): TrainingAction => ({ type: 'move', uci })
const cpu: TrainingAction = { type: 'cpu' }

describe('pickVariation', () => {
  const A = { id: 'a', weight: 3 }
  const B = { id: 'b', weight: 1 }
  const C = { id: 'c', weight: 1 }

  it('OPN-02 nunca devolve a variação do treino anterior quando o repertório tem mais de uma', () => {
    const rng = seededRng(7)
    for (const last of ['a', 'b', 'c']) {
      for (let i = 0; i < 200; i++) {
        expect(pickVariation([A, B, C], last, rng)?.id).not.toBe(last)
      }
    }
    // com duas, a escolha é sempre a outra, saia o número que sair
    for (const value of [0, 0.5, 0.999999]) {
      expect(pickVariation([A, B], 'a', () => value)).toBe(B)
      expect(pickVariation([A, B], 'b', () => value)).toBe(A)
    }
  })

  it('OPN-02 com uma variação só, usa ela, mesmo sendo a do treino anterior', () => {
    expect(pickVariation([A], 'a', seededRng(1))).toBe(A)
    expect(pickVariation([A], null, seededRng(1))).toBe(A)
  })

  it('OPN-02 sem treino anterior, ou com um anterior que saiu do repertório, todas concorrem', () => {
    const seen = new Set<string>()
    const rng = seededRng(3)
    for (let i = 0; i < 200; i++) seen.add(pickVariation([A, B, C], null, rng)?.id ?? '')
    expect([...seen].sort()).toEqual(['a', 'b', 'c'])

    const afterRemoved = new Set<string>()
    for (let i = 0; i < 200; i++) afterRemoved.add(pickVariation([A, B, C], 'removida', rng)?.id ?? '')
    expect([...afterRemoved].sort()).toEqual(['a', 'b', 'c'])
  })

  it('OPN-02 o sorteio segue o peso: a fatia de cada variação é o peso dela sobre o total', () => {
    // pesos 3, 1, 1: [0, 0.6) é a, [0.6, 0.8) é b, [0.8, 1) é c
    expect(pickVariation([A, B, C], null, () => 0)?.id).toBe('a')
    expect(pickVariation([A, B, C], null, () => 0.59)?.id).toBe('a')
    expect(pickVariation([A, B, C], null, () => 0.61)?.id).toBe('b')
    expect(pickVariation([A, B, C], null, () => 0.79)?.id).toBe('b')
    expect(pickVariation([A, B, C], null, () => 0.81)?.id).toBe('c')
    expect(pickVariation([A, B, C], null, () => 0.999999)?.id).toBe('c')
    // fora a anterior, os pesos que sobram dividem o sorteio: b e c, meio a meio
    expect(pickVariation([A, B, C], 'a', () => 0.49)?.id).toBe('b')
    expect(pickVariation([A, B, C], 'a', () => 0.51)?.id).toBe('c')
  })

  it('OPN-02 em muitos sorteios a variação de peso 3 sai perto de três vezes mais que a de peso 1', () => {
    const rng = seededRng(42)
    const count: Record<string, number> = { a: 0, b: 0, c: 0 }
    for (let i = 0; i < 5000; i++) {
      const picked = pickVariation([A, B, C], null, rng)
      if (picked) count[picked.id] = (count[picked.id] ?? 0) + 1
    }
    expect(count.a).toBeGreaterThan(2800)
    expect(count.a).toBeLessThan(3200)
    expect(count.b).toBeGreaterThan(850)
    expect(count.b).toBeLessThan(1150)
  })

  it('OPN-02 repertório vazio não tem o que sortear', () => {
    expect(pickVariation([], null, seededRng(1))).toBeNull()
  })
})

describe('trainingReduce', () => {
  it('OPN-03 o treino começa na posição inicial, com a vez de quem joga de Brancas', () => {
    const white = start('white', GIUOCO)
    expect(white).toMatchObject({ status: 'your_turn', ply: 0, color: 'white', offBook: null, outcome: null })
    expect(white.variation).toBe(GIUOCO)
    expect(trainingBoard(white).fen).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')
    expect(trainingBoard(white).lastMove).toBeNull()

    // de Pretas, quem abre é a CPU e a pessoa ainda não pode mover
    const black = start('black', SICILIANA)
    expect(black.status).toBe('cpu_turn')
    expect(trainingBoard(black).dests).toEqual({})
  })

  it('OPN-04 o lance do livro avança a linha e passa a vez à CPU', () => {
    const state = run(start('white', GIUOCO), move('e2e4'))
    expect(state).toMatchObject({ status: 'cpu_turn', ply: 1, offBook: null, outcome: null })
    expect(trainingBoard(state).fen).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')
    expect(trainingBoard(state).lastMove?.uci).toBe('e2e4')
    // a explicação do lance da pessoa é a do mesmo nó da linha
    expect(lastPlayedBy(state, 'you')).toEqual({ index: 0, node: GIUOCO.line[0] })
    expect(lastPlayedBy(state, 'cpu')).toBeNull()
  })

  it('OPN-06 a CPU joga o lance da variação e devolve a vez, com a explicação do nó dela', () => {
    const state = run(start('white', GIUOCO), move('e2e4'), cpu)
    expect(state).toMatchObject({ status: 'your_turn', ply: 2 })
    expect(trainingBoard(state).lastMove?.san).toBe('e5')
    expect(lastPlayedBy(state, 'cpu')).toEqual({ index: 1, node: GIUOCO.line[1] })
    expect(lastPlayedBy(state, 'you')).toEqual({ index: 0, node: GIUOCO.line[0] })
    // na vez da pessoa o tabuleiro oferece os lances legais
    expect(trainingBoard(state).dests.g1).toEqual(expect.arrayContaining(['f3', 'h3']))
  })

  it('OPN-06 a CPU só joga na vez dela', () => {
    const yourTurn = start('white', GIUOCO)
    expect(trainingReduce(yourTurn, cpu)).toBe(yourTurn)
    // e a pessoa não joga na vez da CPU
    const cpuTurn = run(yourTurn, move('e2e4'))
    expect(trainingReduce(cpuTurn, move('g1f3'))).toBe(cpuTurn)
  })

  it('OPN-05 um lance legal fora do livro leva a off_book com o lance do livro e o porquê do mesmo nó', () => {
    const before = run(start('white', GIUOCO), move('e2e4'), cpu)
    const state = trainingReduce(before, move('b1c3'))
    expect(state.status).toBe('off_book')
    expect(state.ply).toBe(2)
    expect(state.offBook?.book).toBe(GIUOCO.line[2])
    expect(state.offBook?.book).toEqual({ san: 'Nf3', why: 'Explicação 3 de giuoco: Nf3.', voz: VOZ })
    expect(state.offBook?.move).toMatchObject({ uci: 'b1c3', san: 'Nc3' })
    // o tabuleiro mostra o lance que a pessoa fez, parado
    expect(trainingBoard(state).lastMove?.uci).toBe('b1c3')
    expect(trainingBoard(state).fen).toBe(state.offBook?.fen)
    expect(trainingBoard(state).dests).toEqual({})
  })

  it('OPN-05 em off_book a CPU não joga e nenhum outro lance entra: só desfazer ou seguir', () => {
    const offBook = run(start('white', GIUOCO), move('d2d4'))
    expect(offBook.status).toBe('off_book')
    expect(trainingReduce(offBook, cpu)).toBe(offBook)
    expect(trainingReduce(offBook, move('e2e4'))).toBe(offBook)
    expect(trainingReduce(offBook, move('e7e5'))).toBe(offBook)
  })

  it('OPN-05 desfazer volta ao lance do livro, na mesma posição de antes do desvio', () => {
    const before = run(start('white', GIUOCO), move('e2e4'), cpu)
    const back = run(before, move('b1c3'), { type: 'undo' })
    expect(back).toEqual(before)
    // e o lance do livro segue valendo, sem penalidade
    expect(trainingReduce(back, move('g1f3'))).toMatchObject({ status: 'cpu_turn', ply: 3 })
  })

  it('OPN-05 continuar mesmo assim encerra o treino sem concluir a linha', () => {
    const left = run(start('white', GIUOCO), move('e2e4'), cpu, move('b1c3'), { type: 'leave' })
    expect(left).toMatchObject({ status: 'done', outcome: 'left', ply: 2, offBook: null })
    // o resumo vai até onde o livro foi seguido
    expect(trainingBoard(left).lastMove?.san).toBe('e5')
    // depois de encerrado, nada mais muda
    expect(trainingReduce(left, move('g1f3'))).toBe(left)
    expect(trainingReduce(left, cpu)).toBe(left)
    expect(trainingReduce(left, { type: 'undo' })).toBe(left)
  })

  it('OPN-05 desfazer e seguir só existem fora do livro', () => {
    const state = start('white', GIUOCO)
    expect(trainingReduce(state, { type: 'undo' })).toBe(state)
    expect(trainingReduce(state, { type: 'leave' })).toBe(state)
  })

  it('OPN-05 um lance ilegal não é lance: o estado não muda', () => {
    const state = start('white', GIUOCO)
    expect(trainingReduce(state, move('e2e5'))).toBe(state)
    expect(trainingReduce(state, move('e7e5'))).toBe(state)
    expect(trainingReduce(state, move('xx'))).toBe(state)
  })

  it('OPN-05 todo lance legal diferente do livro, em toda vez da pessoa, leva a off_book com o porquê', () => {
    let state = start('white', GIUOCO)
    let tried = 0
    while (state.status !== 'done') {
      if (state.status === 'cpu_turn') {
        state = trainingReduce(state, cpu)
        continue
      }
      const book = state.moves[state.ply]
      for (const other of legalMoves(state.positions[state.ply] as Position)) {
        if (other.uci === book?.uci) continue
        const off = trainingReduce(state, move(other.uci))
        expect(off.status, other.san).toBe('off_book')
        expect(off.offBook?.book).toBe(GIUOCO.line[state.ply])
        expect(off.offBook?.book.why.length).toBeGreaterThan(0)
        tried++
      }
      state = trainingReduce(state, move(book?.uci ?? ''))
    }
    expect(tried).toBeGreaterThan(100)
  })

  it('OPN-07 o último lance da linha, quando é da pessoa, encerra o treino como concluído', () => {
    const state = run(start('white', GIUOCO), move('e2e4'), cpu, move('g1f3'), cpu, move('f1c4'), cpu, move('c2c3'))
    expect(state).toMatchObject({ status: 'done', outcome: 'completed', ply: 7 })
    expect(trainingBoard(state).lastMove?.san).toBe('c3')
    expect(trainingBoard(state).dests).toEqual({})
  })

  it('OPN-07 quando o último lance é da CPU, o treino também termina concluído', () => {
    const state = run(start('black', SICILIANA), cpu, move('c7c5'), cpu, move('d7d6'), cpu)
    expect(state).toMatchObject({ status: 'done', outcome: 'completed', ply: 5 })
    expect(lastPlayedBy(state, 'cpu')).toEqual({ index: 4, node: SICILIANA.line[4] })
    expect(lastPlayedBy(state, 'you')).toEqual({ index: 3, node: SICILIANA.line[3] })
  })

  it('OPN-06 de Pretas, os lances pares são da CPU e os ímpares são da pessoa', () => {
    expect([0, 1, 2, 3].map((index) => trainingSideAt('black', index))).toEqual(['cpu', 'you', 'cpu', 'you'])
    expect([0, 1, 2, 3].map((index) => trainingSideAt('white', index))).toEqual(['you', 'cpu', 'you', 'cpu'])
    const state = run(start('black', SICILIANA), cpu)
    expect(state.status).toBe('your_turn')
    expect(trainingReduce(state, move('e7e5')).status).toBe('off_book')
    expect(trainingReduce(state, move('c7c5')).status).toBe('cpu_turn')
  })

  it('OPN-09 uma linha com lance ilegal não vira treino', () => {
    expect(startTraining('white', variation('quebrada', ['e4', 'e5', 'Nf6']))).toBeNull()
    expect(startTraining('white', variation('quebrada', ['e5']))).toBeNull()
  })
})

describe('suggestOpening', () => {
  const LIST = [
    { id: 'italiana', variations: [{ id: 'a' }, { id: 'b' }] },
    { id: 'siciliana', variations: [{ id: 'c' }] },
  ]

  it('OPN-01 o atalho aponta a primeira abertura, na ordem do conteúdo, com variação por ver', () => {
    expect(suggestOpening(LIST, {})?.id).toBe('italiana')
    expect(suggestOpening(LIST, { italiana: { seen: ['a'], total: 2, last: 'a' } })?.id).toBe('italiana')
    expect(suggestOpening(LIST, { italiana: { seen: ['a', 'b'], total: 2, last: 'b' } })?.id).toBe('siciliana')
  })

  it('OPN-01 com todas as variações vistas volta à primeira abertura, e sem aberturas não aponta nada', () => {
    const all = {
      italiana: { seen: ['a', 'b'], total: 2, last: 'b' },
      siciliana: { seen: ['c'], total: 1, last: 'c' },
    }
    expect(suggestOpening(LIST, all)?.id).toBe('italiana')
    expect(suggestOpening([], {})).toBeNull()
  })
})
