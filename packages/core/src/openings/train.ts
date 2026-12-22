import { legalDests, type Move, type Position, startPosition, trySan, tryUci } from '../chess/position'
import type { OpeningMove, OpeningVariation } from '../contract/content'
import type { Color } from '../contract/primitives'

/**
 * Máquina do treino de abertura (OPN-03..OPN-08, N6).
 *
 * A CPU não usa o motor: ela joga os lances da variação sorteada (D-04). A
 * pessoa joga os lances da sua cor. Um lance legal diferente do da linha leva
 * a `off_book`, que guarda o lance do livro e o porquê dele, tirados do mesmo
 * nó do conteúdo (N5). De `off_book` só saem `undo` e `leave`; a CPU não joga
 * nele.
 */
export type TrainingStatus = 'your_turn' | 'cpu_turn' | 'off_book' | 'done'

/** Quem joga um lance da linha: a pessoa ou a CPU. */
export type TrainingSide = 'you' | 'cpu'

export interface TrainingState {
  status: TrainingStatus
  /** A cor que a pessoa treina. */
  color: Color
  variation: OpeningVariation
  /** Quantos lances da linha já foram jogados. */
  ply: number
  /** A linha resolvida desde a posição inicial: `moves[i]` é o lance de `variation.line[i]`. */
  moves: readonly Move[]
  /** `positions[i]` é a posição antes do lance `i`; a última é a do fim da linha. */
  positions: readonly Position[]
  /** Em `off_book`: o lance que a pessoa jogou, a posição com ele e o nó do livro que era esperado. */
  offBook: { move: Move; fen: string; book: OpeningMove } | null
  /**
   * Em `done`: `completed` quando a linha foi até o fim; `left` quando a pessoa
   * seguiu fora do livro, o que encerra o treino sem contar a variação (DA-03).
   */
  outcome: 'completed' | 'left' | null
}

export type TrainingAction =
  /** A pessoa jogou um lance, em UCI. */
  | { type: 'move'; uci: string }
  /** A CPU joga o lance dela na linha. */
  | { type: 'cpu' }
  /** "Desfazer": volta do desvio para o lance do livro. */
  | { type: 'undo' }
  /** "Continuar mesmo assim": encerra o treino desta linha. */
  | { type: 'leave' }

/** Tempo entre o lance da pessoa e a resposta da CPU, em ms. */
export const CPU_REPLY_MS = 600

/** O computador da partida "pensa" pelo menos isto, contando o tempo do motor. */
export const CPU_MIN_THINK_MS = 600

/** De quem é o lance `index` da linha. As Brancas jogam os lances pares. */
export function trainingSideAt(color: Color, index: number): TrainingSide {
  return (index % 2 === 0) === (color === 'white') ? 'you' : 'cpu'
}

function statusAt(state: Pick<TrainingState, 'color' | 'moves'>, ply: number): TrainingStatus {
  if (ply >= state.moves.length) return 'done'
  return trainingSideAt(state.color, ply) === 'you' ? 'your_turn' : 'cpu_turn'
}

/**
 * Começa o treino de uma variação. A linha inteira passa por `trySan` desde a
 * posição inicial (N1); se algum lance não for legal, não há treino (`null`).
 */
export function startTraining(color: Color, variation: OpeningVariation): TrainingState | null {
  const moves: Move[] = []
  const positions: Position[] = [startPosition()]
  for (const node of variation.line) {
    const played = trySan(positions[positions.length - 1] as Position, node.san)
    if (!played.ok) return null
    moves.push(played.move)
    positions.push(played.pos)
  }
  return {
    status: statusAt({ color, moves }, 0),
    color,
    variation,
    ply: 0,
    moves,
    positions,
    offBook: null,
    outcome: null,
  }
}

function advance(state: TrainingState): TrainingState {
  const ply = state.ply + 1
  const status = statusAt(state, ply)
  return { ...state, ply, status, outcome: status === 'done' ? 'completed' : null }
}

export function trainingReduce(state: TrainingState, action: TrainingAction): TrainingState {
  switch (action.type) {
    case 'move': {
      if (state.status !== 'your_turn') return state
      const played = tryUci(state.positions[state.ply] as Position, action.uci)
      // Lance ilegal não é lance: nada muda (N1).
      if (!played.ok) return state
      if (played.move.uci === state.moves[state.ply]?.uci) return advance(state)
      return {
        ...state,
        status: 'off_book',
        offBook: { move: played.move, fen: played.pos.fen, book: state.variation.line[state.ply] as OpeningMove },
      }
    }
    case 'cpu':
      return state.status === 'cpu_turn' ? advance(state) : state
    case 'undo':
      return state.status === 'off_book' ? { ...state, status: 'your_turn', offBook: null } : state
    case 'leave':
      return state.status === 'off_book' ? { ...state, status: 'done', offBook: null, outcome: 'left' } : state
  }
}

/** O que o tabuleiro desenha: a posição, o último lance e, na vez da pessoa, os destinos legais. */
export function trainingBoard(state: TrainingState): {
  fen: string
  lastMove: Move | null
  dests: Record<string, string[]>
} {
  const position = state.positions[state.ply] as Position
  if (state.offBook) return { fen: state.offBook.fen, lastMove: state.offBook.move, dests: {} }
  return {
    fen: position.fen,
    lastMove: state.moves[state.ply - 1] ?? null,
    dests: state.status === 'your_turn' ? legalDests(position) : {},
  }
}

/** Um lance já jogado da linha: o nó do conteúdo e a posição dele na linha. */
export interface PlayedNode {
  index: number
  node: OpeningMove
}

/** O último lance já jogado de um lado, com a explicação do mesmo nó (OPN-04, OPN-06). */
export function lastPlayedBy(state: TrainingState, side: TrainingSide): PlayedNode | null {
  for (let index = state.ply - 1; index >= 0; index--) {
    if (trainingSideAt(state.color, index) === side) {
      return { index, node: state.variation.line[index] as OpeningMove }
    }
  }
  return null
}
