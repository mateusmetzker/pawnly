/**
 * O motor de xadrez da partida contra o computador (PLY-01, PLY-03, PLY-07,
 * PLY-09): fala UCI com o Stockfish num Web Worker, com tempo limite.
 *
 * S1: só a interface, o erro e o motor falso dos testes. O S5 é dono desta
 * pasta e entrega `UciEngine(transport)`, `WorkerTransport(ENGINE_URL)` e a
 * escolha do motor falso pelo `localStorage` quando a imagem é a do e2e.
 */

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

/** Onde o build serve os arquivos do motor (copiados por `scripts/copy-engine.mjs`). */
export const ENGINE_URL = '/engine/stockfish-19-lite-single.js'

/** A chave do `localStorage` que troca o motor pelo roteirizado, só na imagem do e2e. */
export const FAKE_ENGINE_KEY = 'pawnly-engine'

/** A imagem do e2e é construída com `VITE_ALLOW_FAKE_ENGINE=1`; a da stack no ar, não. */
export const FAKE_ENGINE_ALLOWED = import.meta.env.VITE_ALLOW_FAKE_ENGINE === '1'

export type FakeReply = string | EngineFailure | ((fen: string) => string | EngineFailure)

export interface FakeEngineScript {
  /** Respostas de `bestMove`, na ordem dos pedidos. Acabando a lista, vale a última. */
  moves?: FakeReply[]
  /** Respostas de `hint`. */
  hints?: FakeReply[]
  /** `init` falha com `EngineError('load')`. */
  failLoad?: boolean
  /** Atraso de cada resposta, em ms. */
  delayMs?: number
}

function isFailure(reply: string): reply is EngineFailure {
  return reply === 'load' || reply === 'timeout' || reply === 'crashed'
}

/** Motor roteirizado para os testes: responde o que o roteiro manda, sem pensar. */
export class FakeEngine implements Engine {
  /** Os pedidos recebidos, para o teste conferir a posição e o nível enviados. */
  readonly requests: { kind: 'bestMove' | 'hint'; fen: string; level?: number }[] = []
  private readonly script: FakeEngineScript
  private moveIndex = 0
  private hintIndex = 0
  private disposed = false

  constructor(script: FakeEngineScript = {}) {
    this.script = script
  }

  async init(): Promise<void> {
    if (this.script.failLoad) throw new EngineError('load')
  }

  async bestMove(request: BestMoveRequest): Promise<{ uci: string }> {
    this.requests.push({ kind: 'bestMove', fen: request.fen, level: request.level })
    const replies = this.script.moves ?? []
    const reply = replies[Math.min(this.moveIndex, replies.length - 1)]
    this.moveIndex++
    return this.answer(reply, request.fen, request.signal)
  }

  async hint(request: HintRequest): Promise<{ uci: string }> {
    this.requests.push({ kind: 'hint', fen: request.fen })
    const replies = this.script.hints ?? []
    const reply = replies[Math.min(this.hintIndex, replies.length - 1)]
    this.hintIndex++
    return this.answer(reply, request.fen, request.signal)
  }

  dispose(): void {
    this.disposed = true
  }

  private async answer(reply: FakeReply | undefined, fen: string, signal?: AbortSignal): Promise<{ uci: string }> {
    if (this.disposed) throw new EngineError('crashed', 'engine disposed')
    const delay = this.script.delayMs ?? 0
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay))
    if (signal?.aborted) throw new DOMException('aborted', 'AbortError')
    const value = typeof reply === 'function' ? reply(fen) : reply
    if (value === undefined) throw new EngineError('timeout', 'fake engine has no scripted reply')
    if (isFailure(value)) throw new EngineError(value)
    return { uci: value }
  }
}
