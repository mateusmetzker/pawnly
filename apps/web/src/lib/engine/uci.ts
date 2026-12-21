import {
  ENGINE_STOP_GRACE_MS,
  ENGINE_TIMEOUT_MS,
  engineOptions,
  goCommand,
  HINT_OPTIONS,
  HINT_SEARCH,
  hintGoCommand,
  levelInfo,
} from '@pawnly/core'
import { type BestMoveRequest, type Engine, EngineError, type HintRequest } from './types'

/**
 * O canal até um motor UCI: uma linha de texto por vez, nos dois sentidos. No
 * navegador é um Web Worker (`WorkerTransport`); nos testes, um processo do
 * Node com o Stockfish de verdade ou um roteiro (`ScriptedTransport`).
 */
export interface UciTransport {
  post(line: string): void
  /** Uma linha de saída do motor por chamada. */
  onLine(listener: (line: string) => void): void
  /** O motor morreu: não carregou ou lançou erro. */
  onError(listener: () => void): void
  terminate(): void
}

export interface UciEngineOptions {
  /** Quanto esperar a carga e cada resposta antes de dar o motor como perdido (PLY-09). */
  timeoutMs?: number
}

interface Waiter {
  onLine(line: string): void
  onFail(error: EngineError): void
}

function abortError(): DOMException {
  return new DOMException('aborted', 'AbortError')
}

/**
 * Fala UCI com o Stockfish, um pedido por vez (PLY-01, PLY-03, PLY-07, PLY-09).
 *
 * - O nível vira `UCI_Elo` ou `Skill Level`, profundidade e tempo máximo (`LEVELS` do core);
 *   o motor para no que vier primeiro. Passando da folga, o motor recebe `stop`.
 * - Carga ou resposta além de 15 s vira `EngineError`. Depois de uma falha o
 *   motor não volta: quem chama cria outro ("Tentar de novo").
 * - Um pedido cancelado pelo `signal` é rejeitado na hora com `AbortError`; o
 *   motor recebe `stop` e o pedido seguinte espera essa busca terminar.
 */
export class UciEngine implements Engine {
  private readonly transport: UciTransport
  private readonly timeoutMs: number
  private queue: Promise<unknown> = Promise.resolve()
  private loading: Promise<void> | null = null
  private loaded = false
  private waiter: Waiter | null = null
  private failure: EngineError | null = null

  constructor(transport: UciTransport, options: UciEngineOptions = {}) {
    this.transport = transport
    this.timeoutMs = options.timeoutMs ?? ENGINE_TIMEOUT_MS
    transport.onLine((line) => this.waiter?.onLine(line))
    transport.onError(() => this.fail(new EngineError(this.loaded ? 'crashed' : 'load')))
  }

  init(): Promise<void> {
    this.loading ??= this.enqueue(async () => {
      await this.ask('uci', 'uciok')
      await this.ask('isready', 'readyok')
      this.loaded = true
    })
    return this.loading
  }

  bestMove({ fen, level, signal }: BestMoveRequest): Promise<{ uci: string }> {
    const { movetime } = levelInfo(level)
    return this.request({ fen, options: engineOptions(level), go: goCommand(level), movetime }, signal)
  }

  hint({ fen, signal }: HintRequest): Promise<{ uci: string }> {
    return this.request({ fen, options: HINT_OPTIONS, go: hintGoCommand(), movetime: HINT_SEARCH.movetime }, signal)
  }

  dispose(): void {
    this.fail(new EngineError('crashed', 'engine disposed'))
  }

  /** Enfileira: o motor só ouve um pedido depois de responder o anterior. */
  private enqueue<T>(job: () => Promise<T>): Promise<T> {
    const run = this.queue.then(job, job)
    this.queue = run.catch(() => undefined)
    return run
  }

  /** O motor não serve mais: o pedido em andamento e os próximos falham com o mesmo erro. */
  private fail(error: EngineError): void {
    if (this.failure !== null) return
    this.failure = error
    this.transport.terminate()
    this.waiter?.onFail(error)
  }

  /** Manda um comando da carga e espera a linha que o encerra. */
  private ask(command: string, expected: string): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      if (this.failure !== null) {
        reject(this.failure)
        return
      }
      const deadline = setTimeout(() => this.fail(new EngineError('load')), this.timeoutMs)
      const done = () => {
        clearTimeout(deadline)
        this.waiter = null
      }
      this.waiter = {
        onLine: (line) => {
          if (line !== expected) return
          done()
          resolve()
        },
        onFail: (error) => {
          done()
          reject(error)
        },
      }
      this.transport.post(command)
    })
  }

  private request(search: Search, signal: AbortSignal | undefined): Promise<{ uci: string }> {
    if (signal?.aborted) return Promise.reject(abortError())
    const job = this.init().then(() => this.enqueue(() => this.search(search, signal)))
    if (signal === undefined) return job
    // Quem cancelou não espera o motor parar: a espera fica na fila, para o pedido seguinte.
    return new Promise<{ uci: string }>((resolve, reject) => {
      const onAbort = () => reject(abortError())
      signal.addEventListener('abort', onAbort, { once: true })
      job.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort))
    })
  }

  private search({ fen, options, go, movetime }: Search, signal: AbortSignal | undefined): Promise<{ uci: string }> {
    return new Promise<{ uci: string }>((resolve, reject) => {
      // Cancelado ainda na fila: o motor nem fica sabendo.
      if (signal?.aborted) {
        reject(abortError())
        return
      }
      if (this.failure !== null) {
        reject(this.failure)
        return
      }
      let aborted = false
      const stop = () => this.transport.post('stop')
      const onAbort = () => {
        aborted = true
        stop()
      }
      const overtime = setTimeout(stop, movetime + ENGINE_STOP_GRACE_MS)
      const deadline = setTimeout(() => this.fail(new EngineError('timeout')), this.timeoutMs)
      const done = () => {
        clearTimeout(overtime)
        clearTimeout(deadline)
        signal?.removeEventListener('abort', onAbort)
        this.waiter = null
      }
      this.waiter = {
        onLine: (line) => {
          if (!line.startsWith('bestmove')) return
          done()
          if (aborted) reject(abortError())
          else resolve({ uci: line.split(/\s+/)[1] ?? '' })
        },
        onFail: (error) => {
          done()
          reject(error)
        },
      }
      signal?.addEventListener('abort', onAbort, { once: true })
      for (const option of options) this.transport.post(option)
      this.transport.post(`position fen ${fen}`)
      this.transport.post(go)
    })
  }
}

interface Search {
  fen: string
  options: readonly string[]
  go: string
  movetime: number
}
