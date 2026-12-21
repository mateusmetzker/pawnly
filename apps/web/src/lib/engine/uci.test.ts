import { LEVELS, START_FEN } from '@pawnly/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  chooseTransport,
  ENGINE_URL,
  EngineError,
  FAKE_ENGINE_KEY,
  ScriptedTransport,
  UciEngine,
  WorkerTransport,
} from './index'
import type { UciTransport } from './uci'

/** Um motor que só fala quando o teste manda. */
class ManualTransport implements UciTransport {
  readonly sent: string[] = []
  terminated = false
  private line: (line: string) => void = () => {}
  private error: () => void = () => {}

  post(line: string): void {
    this.sent.push(line)
    // a carga responde sozinha; as buscas ficam com o teste
    if (this.autoLoad && line === 'uci') queueMicrotask(() => this.line('uciok'))
    if (this.autoLoad && line === 'isready') queueMicrotask(() => this.line('readyok'))
  }
  onLine(listener: (line: string) => void): void {
    this.line = listener
  }
  onError(listener: () => void): void {
    this.error = listener
  }
  terminate(): void {
    this.terminated = true
  }

  autoLoad = true
  emit(line: string): void {
    this.line(line)
  }
  crash(): void {
    this.error()
  }
  /** Os comandos de busca que o motor ouviu, sem a conversa da carga. */
  searches(): string[] {
    return this.sent.filter((line) => line !== 'uci' && line !== 'isready')
  }
}

const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'

/** Deixa as promessas pendentes andarem, sem mexer no relógio. */
async function settle(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0)
}

/** O estado de uma promessa agora, sem esperar por ela. */
async function stateOf(promise: Promise<unknown>): Promise<'pending' | 'resolved' | 'rejected'> {
  const pending = Symbol('pending')
  try {
    return (await Promise.race([promise, Promise.resolve(pending)])) === pending ? 'pending' : 'resolved'
  } catch {
    return 'rejected'
  }
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('UciEngine: a conversa com o motor', () => {
  it('PLY-01 o nível 1 pede ao motor Skill Level 0, profundidade 1 e 200 ms; o nível 8, força máxima', async () => {
    const transport = new ManualTransport()
    const engine = new UciEngine(transport)

    const first = engine.bestMove({ fen: AFTER_E4, level: 1 })
    await settle()
    expect(transport.searches()).toEqual([
      'setoption name Skill Level value 0',
      `position fen ${AFTER_E4}`,
      'go depth 1 movetime 200',
    ])
    transport.emit('info depth 1 score cp 12 pv e7e5')
    transport.emit('bestmove e7e5 ponder g1f3')
    await expect(first).resolves.toEqual({ uci: 'e7e5' })

    const last = engine.bestMove({ fen: AFTER_E4, level: 8 })
    await settle()
    expect(transport.searches().slice(3)).toEqual([
      'setoption name Skill Level value 20',
      `position fen ${AFTER_E4}`,
      'go depth 16 movetime 4000',
    ])
    transport.emit('bestmove c7c5')
    await expect(last).resolves.toEqual({ uci: 'c7c5' })
  })

  it('PLY-01 os 8 níveis pedem força e tempo que só crescem do Aprendiz ao Mestre', async () => {
    const transport = new ManualTransport()
    const engine = new UciEngine(transport)
    const asked: { skill: number; depth: number; movetime: number }[] = []
    for (const { level } of LEVELS) {
      const before = transport.searches().length
      const request = engine.bestMove({ fen: START_FEN, level })
      await settle()
      const [option, , go] = transport.searches().slice(before)
      const parsed = /^go depth (\d+) movetime (\d+)$/.exec(go ?? '')
      asked.push({
        skill: Number(/^setoption name Skill Level value (\d+)$/.exec(option ?? '')?.[1]),
        depth: Number(parsed?.[1]),
        movetime: Number(parsed?.[2]),
      })
      transport.emit('bestmove e2e4')
      await request
    }
    expect(asked).toHaveLength(8)
    expect(asked[0]?.skill).toBe(0)
    expect(asked[7]?.skill).toBe(20)
    for (let index = 1; index < asked.length; index++) {
      const weaker = asked[index - 1] as (typeof asked)[number]
      const stronger = asked[index] as (typeof asked)[number]
      expect(stronger.skill).toBeGreaterThan(weaker.skill)
      expect(stronger.depth).toBeGreaterThan(weaker.depth)
      expect(stronger.movetime).toBeGreaterThan(weaker.movetime)
    }
  })

  it('PLY-03 em todo nível, um motor que demora é mandado parar antes do limite: 3 s até o nível 6, 8 s no 7 e no 8', async () => {
    const transport = new ManualTransport()
    const engine = new UciEngine(transport)
    for (const { level } of LEVELS) {
      const limit = level <= 6 ? 3000 : 8000
      const stopsBefore = transport.sent.filter((line) => line === 'stop').length
      const request = engine.bestMove({ fen: START_FEN, level })
      await settle()
      // meio segundo antes do limite o motor já ouviu `stop`: sobra tempo para ele devolver o lance
      await vi.advanceTimersByTimeAsync(limit - 500)
      expect(transport.sent.filter((line) => line === 'stop').length, `nível ${level}`).toBe(stopsBefore + 1)
      transport.emit('bestmove e2e4')
      await expect(request).resolves.toEqual({ uci: 'e2e4' })
    }
  })

  it('PLY-03 se o motor passa 1,5 s do tempo do nível, recebe stop e o lance que ele devolve vale', async () => {
    const transport = new ManualTransport()
    const engine = new UciEngine(transport)
    const request = engine.bestMove({ fen: AFTER_E4, level: 1 })
    await settle()

    await vi.advanceTimersByTimeAsync(200 + 1500 - 1)
    expect(transport.sent).not.toContain('stop')
    await vi.advanceTimersByTimeAsync(1)
    expect(transport.sent.filter((line) => line === 'stop')).toHaveLength(1)

    transport.emit('bestmove g8f6')
    await expect(request).resolves.toEqual({ uci: 'g8f6' })
  })

  it('PLY-07 a dica pede o melhor lance em força máxima: Skill Level 20, profundidade 12, até 1 s', async () => {
    const transport = new ManualTransport()
    const engine = new UciEngine(transport)
    const request = engine.hint({ fen: START_FEN })
    await settle()
    expect(transport.searches()).toEqual([
      'setoption name Skill Level value 20',
      `position fen ${START_FEN}`,
      'go depth 12 movetime 1000',
    ])
    transport.emit('bestmove g1f3 ponder d7d5')
    await expect(request).resolves.toEqual({ uci: 'g1f3' })
  })

  it('PLY-09 sem resposta por 15 s, o pedido falha com timeout e o motor é encerrado', async () => {
    const transport = new ManualTransport()
    const engine = new UciEngine(transport)
    const request = engine.bestMove({ fen: AFTER_E4, level: 3 })
    const failed = request.catch((error: unknown) => error)
    await settle()

    await vi.advanceTimersByTimeAsync(14_999)
    expect(await stateOf(request)).toBe('pending')
    expect(transport.terminated).toBe(false)

    await vi.advanceTimersByTimeAsync(1)
    const error = await failed
    expect(error).toBeInstanceOf(EngineError)
    expect((error as EngineError).reason).toBe('timeout')
    expect(transport.terminated).toBe(true)

    // o motor perdido não volta: o pedido seguinte falha do mesmo jeito, sem esperar
    await expect(engine.bestMove({ fen: AFTER_E4, level: 3 })).rejects.toMatchObject({ reason: 'timeout' })
  })

  it('PLY-09 motor que não termina de carregar em 15 s falha com load', async () => {
    const transport = new ManualTransport()
    transport.autoLoad = false
    const engine = new UciEngine(transport)
    const loading = engine.init()
    const failed = loading.catch((error: unknown) => error)
    await settle()
    expect(transport.sent).toEqual(['uci'])

    await vi.advanceTimersByTimeAsync(14_999)
    expect(await stateOf(loading)).toBe('pending')
    await vi.advanceTimersByTimeAsync(1)
    expect(await failed).toMatchObject({ name: 'EngineError', reason: 'load' })
    expect(transport.terminated).toBe(true)
    await expect(engine.bestMove({ fen: AFTER_E4, level: 1 })).rejects.toMatchObject({ reason: 'load' })
  })

  it('PLY-09 erro do worker antes de carregar é falha de carga; depois de carregado, é motor quebrado', async () => {
    const neverLoaded = new ManualTransport()
    neverLoaded.autoLoad = false
    const first = new UciEngine(neverLoaded)
    const loading = first.init().catch((error: unknown) => error)
    await settle()
    neverLoaded.crash()
    expect(await loading).toMatchObject({ name: 'EngineError', reason: 'load' })

    const loaded = new ManualTransport()
    const second = new UciEngine(loaded)
    const request = second.bestMove({ fen: AFTER_E4, level: 2 }).catch((error: unknown) => error)
    await settle()
    loaded.crash()
    expect(await request).toMatchObject({ name: 'EngineError', reason: 'crashed' })
    expect(loaded.terminated).toBe(true)
  })

  it('PLY-06 o pedido cancelado é rejeitado na hora, o motor recebe stop e o pedido seguinte espera a busca parar', async () => {
    const transport = new ManualTransport()
    const engine = new UciEngine(transport)
    const abort = new AbortController()
    const cancelled = engine.bestMove({ fen: AFTER_E4, level: 8, signal: abort.signal })
    const outcome = cancelled.catch((error: unknown) => error)
    await settle()

    abort.abort()
    expect(await outcome).toMatchObject({ name: 'AbortError' })
    expect(transport.sent.filter((line) => line === 'stop')).toHaveLength(1)

    // o próximo pedido só chega ao motor depois de a busca cancelada devolver o lance dela
    const next = engine.bestMove({ fen: START_FEN, level: 1 })
    await settle()
    expect(transport.searches().filter((line) => line.startsWith('go '))).toHaveLength(1)
    transport.emit('bestmove e7e5')
    await settle()
    expect(transport.searches().filter((line) => line.startsWith('go '))).toEqual([
      'go depth 16 movetime 4000',
      'go depth 1 movetime 200',
    ])
    expect(await stateOf(next)).toBe('pending')
    transport.emit('bestmove d2d4')
    await expect(next).resolves.toEqual({ uci: 'd2d4' })
  })

  it('PLY-06 o pedido cancelado antes de chegar ao motor não manda nada a ele', async () => {
    const transport = new ManualTransport()
    const engine = new UciEngine(transport)
    const abort = new AbortController()
    abort.abort()
    await expect(engine.bestMove({ fen: AFTER_E4, level: 1, signal: abort.signal })).rejects.toMatchObject({
      name: 'AbortError',
    })
    await settle()
    expect(transport.searches()).toEqual([])
  })
})

describe('WorkerTransport: o Stockfish no Web Worker', () => {
  class StubWorker {
    static last: StubWorker | null = null
    onmessage: ((event: { data: unknown }) => void) | null = null
    onerror: (() => void) | null = null
    readonly posted: string[] = []
    terminated = false
    constructor(readonly url: string) {
      StubWorker.last = this
    }
    postMessage(line: string): void {
      this.posted.push(line)
    }
    terminate(): void {
      this.terminated = true
    }
  }

  it('PLY-01 a conversa UCI passa pelo worker: comandos por postMessage, respostas linha a linha', async () => {
    vi.stubGlobal('Worker', StubWorker)
    const engine = new UciEngine(new WorkerTransport(ENGINE_URL))
    const worker = StubWorker.last as StubWorker
    expect(worker.url).toBe('/engine/stockfish-19-lite-single.js')

    const loading = engine.init()
    await settle()
    expect(worker.posted).toEqual(['uci'])
    // o worker pode mandar mais de uma linha na mesma mensagem
    worker.onmessage?.({ data: 'id name Stockfish 19 Lite WASM\nuciok' })
    await settle()
    expect(worker.posted).toEqual(['uci', 'isready'])
    worker.onmessage?.({ data: 'readyok' })
    await loading

    const request = engine.bestMove({ fen: AFTER_E4, level: 1 })
    await settle()
    expect(worker.posted.slice(2)).toEqual([
      'setoption name Skill Level value 0',
      `position fen ${AFTER_E4}`,
      'go depth 1 movetime 200',
    ])
    worker.onmessage?.({ data: 'bestmove e7e5 ponder g1f3' })
    await expect(request).resolves.toEqual({ uci: 'e7e5' })

    engine.dispose()
    expect(worker.terminated).toBe(true)
  })

  it('PLY-09 o arquivo do motor que não carrega no worker vira falha de carga', async () => {
    vi.stubGlobal('Worker', StubWorker)
    const engine = new UciEngine(new WorkerTransport(ENGINE_URL))
    const failed = engine.init().catch((error: unknown) => error)
    await settle()
    StubWorker.last?.onerror?.()
    expect(await failed).toMatchObject({ name: 'EngineError', reason: 'load' })
    expect(StubWorker.last?.terminated).toBe(true)
  })

  it('PLY-09 navegador que não cria o worker vira falha de carga, sem quebrar a tela', async () => {
    vi.stubGlobal(
      'Worker',
      class {
        constructor() {
          throw new Error('SecurityError')
        }
      },
    )
    const engine = new UciEngine(new WorkerTransport(ENGINE_URL))
    await expect(engine.bestMove({ fen: AFTER_E4, level: 1 })).rejects.toMatchObject({
      name: 'EngineError',
      reason: 'load',
    })
  })
})

describe('motor roteirizado do e2e', () => {
  class FakeWorker {
    static created: string[] = []
    onmessage: unknown = null
    onerror: unknown = null
    constructor(url: string) {
      FakeWorker.created.push(url)
    }
    postMessage(): void {}
    terminate(): void {}
  }

  beforeEach(() => {
    FakeWorker.created = []
    vi.stubGlobal('Worker', FakeWorker)
    localStorage.setItem(FAKE_ENGINE_KEY, JSON.stringify({ moves: ['e7e5'] }))
  })

  it('PLY-01 fora do build do e2e a chave do localStorage não troca o motor: a partida usa o Stockfish no worker', () => {
    const transport = chooseTransport(false)
    expect(transport).not.toBeInstanceOf(ScriptedTransport)
    expect(FakeWorker.created).toEqual([ENGINE_URL])
    expect(ENGINE_URL).toBe('/engine/stockfish-19-lite-single.js')
  })

  it('PLY-01 no build do e2e a chave troca o motor pelo roteiro, e sem a chave vale o Stockfish', async () => {
    const scripted = chooseTransport(true)
    expect(scripted).toBeInstanceOf(ScriptedTransport)
    expect(FakeWorker.created).toEqual([])
    await expect(new UciEngine(scripted).bestMove({ fen: AFTER_E4, level: 1 })).resolves.toEqual({ uci: 'e7e5' })

    localStorage.removeItem(FAKE_ENGINE_KEY)
    expect(chooseTransport(true)).not.toBeInstanceOf(ScriptedTransport)
    expect(FakeWorker.created).toEqual([ENGINE_URL])
  })
})
