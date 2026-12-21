import type { GameEndReason, GameResult } from '../contract/events'
import type { GameDoc } from '../contract/game'
import type { Color } from '../contract/primitives'
import type { Rng } from '../random'
import type { Outcome } from './outcome'

/**
 * Partida contra o computador (PLY-01..PLY-10).
 *
 * STUB do S1: as funções devolvem o documento como veio. O S5 é dono desta
 * pasta e entrega as regras; `GameDoc` é contrato congelado, o resto pode mudar.
 */
export interface NewGameOptions {
  level: number
  color: Color | 'random'
  allowTakeback: boolean
  now: Date | number
}

export function newGame(options: NewGameOptions, _rng: Rng): GameDoc {
  const now = options.now instanceof Date ? options.now : new Date(options.now)
  return {
    gameId: '00000000-0000-4000-8000-000000000000',
    status: 'in_progress',
    level: options.level,
    humanColor: options.color === 'random' ? 'white' : options.color,
    allowTakeback: options.allowTakeback,
    moves: [],
    updatedAt: now.toISOString(),
  }
}

export function playMove(doc: GameDoc, _uci: string): GameDoc {
  return doc
}

export function takeback(doc: GameDoc): GameDoc {
  return doc
}

export function resign(doc: GameDoc): GameDoc {
  return doc
}

export interface GameFinish {
  result: GameResult
  reason: GameEndReason
}

export function resultFor(_doc: GameDoc, _outcome: Outcome): GameFinish | null {
  return null
}
