import { type ChildProcess, spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { LEVELS, positionFromFen, START_FEN, tryUci } from '@pawnly/core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ENGINE_URL, UciEngine } from './index'
import type { UciTransport } from './uci'

/**
 * O Stockfish de verdade: o mesmo arquivo que o build copia para `/engine/`,
 * rodando num processo do Node e falado pelo `UciEngine` da partida. No
 * navegador o canal é o Web Worker; a conversa UCI é a mesma.
 */
const ENGINE_FILE = createRequire(import.meta.url).resolve(`stockfish/bin/${ENGINE_URL.split('/').pop()}`)

class ProcessTransport implements UciTransport {
  private readonly child: ChildProcess
  private buffer = ''
  private line: (line: string) => void = () => {}
  private error: () => void = () => {}

  constructor(file: string) {
    this.child = spawn(process.execPath, [file], { stdio: ['pipe', 'pipe', 'ignore'] })
    this.child.stdout?.setEncoding('utf8')
    this.child.stdout?.on('data', (chunk: string) => {
      this.buffer += chunk
      const lines = this.buffer.split('\n')
      this.buffer = lines.pop() ?? ''
      for (const line of lines) if (line.trim() !== '') this.line(line.trim())
    })
    this.child.on('error', () => this.error())
    this.child.on('exit', () => this.error())
  }
  post(line: string): void {
    this.child.stdin?.write(`${line}\n`)
  }
  onLine(listener: (line: string) => void): void {
    this.line = listener
  }
  onError(listener: () => void): void {
    this.error = listener
  }
  terminate(): void {
    this.error = () => {}
    this.child.kill()
  }
}

/** Posições de abertura, meio-jogo e final: o motor é pedido nas três, em cada nível. */
const POSITIONS = [
  'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
  'r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2QK2R w KQ - 4 8',
  '8/5pk1/6p1/8/3R4/6P1/5PK1/2r5 w - - 0 40',
]

describe('Stockfish lite de verdade, em Node', () => {
  it('RAT-01 o motor aceita UCI_LimitStrength e UCI_Elo na faixa da tabela', async () => {
    const transport = new ProcessTransport(ENGINE_FILE)
    const lines: string[] = []
    await new Promise<void>((resolve) => {
      transport.onLine((line) => {
        lines.push(line)
        if (line === 'uciok') resolve()
      })
      transport.post('uci')
    })
    transport.terminate()
    expect(lines).toContain('option name UCI_LimitStrength type check default false')
    const range = /^option name UCI_Elo type spin default \d+ min (\d+) max (\d+)$/
    const [, min, max] = range.exec(lines.find((line) => range.test(line)) ?? '') ?? []
    for (const { elo } of LEVELS) {
      if (elo === null) continue
      expect(elo).toBeGreaterThanOrEqual(Number(min))
      expect(elo).toBeLessThanOrEqual(Number(max))
    }
  })

  let engine: UciEngine

  beforeAll(async () => {
    engine = new UciEngine(new ProcessTransport(ENGINE_FILE))
    await engine.init()
  })

  afterAll(() => {
    engine.dispose()
  })

  it.each(LEVELS.map(({ level, name }) => ({ level, name })))(
    'PLY-03 no nível $level ($name) o motor devolve um lance legal dentro do tempo',
    async ({ level }) => {
      const limit = level <= 6 ? 3000 : 8000
      for (const fen of POSITIONS) {
        const position = positionFromFen(fen)
        if (!position.ok) throw new Error(`FEN inválido no teste: ${fen}`)
        const started = performance.now()
        const { uci } = await engine.bestMove({ fen, level })
        const elapsed = performance.now() - started
        expect(tryUci(position.pos, uci).ok, `nível ${level}: ${uci} em ${fen}`).toBe(true)
        expect(elapsed, `nível ${level} em ${fen}`).toBeLessThanOrEqual(limit)
      }
    },
    60_000,
  )

  it('PLY-07 a dica do motor é um lance legal da posição', async () => {
    const position = positionFromFen(START_FEN)
    if (!position.ok) throw new Error('posição inicial inválida')
    const { uci } = await engine.hint({ fen: START_FEN })
    expect(tryUci(position.pos, uci).ok, uci).toBe(true)
  }, 60_000)

  it('PLY-06 a busca cancelada para logo e o motor segue respondendo', async () => {
    const abort = new AbortController()
    // posição que os testes de antes não buscaram: com ela na tabela do motor, o nível 8 acabaria antes do cancelamento
    const fresh = 'r2q1rk1/1b1nbppp/p2ppn2/1p6/3NPP2/1BN1B3/PPPQ2PP/2KR3R w - - 0 1'
    const cancelled = engine.bestMove({ fen: fresh, level: 8, signal: abort.signal })
    const outcome = cancelled.catch((error: unknown) => error)
    setTimeout(() => abort.abort(), 150)
    expect(await outcome).toMatchObject({ name: 'AbortError' })

    // o pedido seguinte espera a busca cancelada parar; se o `stop` não valesse, levaria os 4 s do nível 8
    const started = performance.now()
    const { uci } = await engine.bestMove({ fen: POSITIONS[0] as string, level: 1 })
    const position = positionFromFen(POSITIONS[0] as string)
    expect(position.ok && tryUci(position.pos, uci).ok, uci).toBe(true)
    expect(performance.now() - started).toBeLessThan(3000)
  }, 60_000)
})
