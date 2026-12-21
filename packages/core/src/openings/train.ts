import type { OpeningVariation } from '../contract/content'

/**
 * Máquina do treino de abertura (OPN-03..OPN-08, N6).
 *
 * STUB do S1: os tipos dão a forma do design e `trainingReduce` devolve o
 * estado como veio. O S4 é dono desta pasta e entrega a máquina; pode mudar
 * estes tipos, que não fazem parte do contrato congelado.
 */
export type TrainingStatus = 'your_turn' | 'cpu_turn' | 'off_book' | 'done'

export interface TrainingState {
  status: TrainingStatus
  variation: OpeningVariation
  /** Quantos lances da linha já foram jogados. */
  ply: number
  /** Em `off_book`: o lance do livro e o porquê dele. */
  book: { san: string; why: string } | null
}

export type TrainingAction = { type: 'move'; san: string } | { type: 'cpu' } | { type: 'undo' } | { type: 'leave' }

export function trainingReduce(state: TrainingState, _action: TrainingAction): TrainingState {
  return state
}
