export interface BestMoveRequest {
  fen: string
  /** Nível da CPU, de 1 a 8 (`LEVELS` do core). */
  level: number
  signal?: AbortSignal
}

export interface HintRequest {
  fen: string
  signal?: AbortSignal
}

export interface Engine {
  /** Carrega o motor. Falha com `EngineError('load')`. */
  init(): Promise<void>
  /** O lance da CPU no nível pedido, em UCI. */
  bestMove(request: BestMoveRequest): Promise<{ uci: string }>
  /** O melhor lance em força máxima, para a dica. */
  hint(request: HintRequest): Promise<{ uci: string }>
  dispose(): void
}

export type EngineFailure = 'load' | 'timeout' | 'crashed'

export class EngineError extends Error {
  readonly reason: EngineFailure
  constructor(reason: EngineFailure, message?: string) {
    super(message ?? `engine ${reason}`)
    this.name = 'EngineError'
    this.reason = reason
  }
}
