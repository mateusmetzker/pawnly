import { hintGoCommand } from '@pawnly/core'
import type { UciTransport } from './uci'

/**
 * Um motor que não pensa: fala UCI e responde o que o roteiro manda. É o
 * transporte dos testes de tela e, na imagem do e2e, o que a chave
 * `pawnly-engine` do `localStorage` põe no lugar do Stockfish.
 *
 * O roteiro em JSON (o valor da chave):
 *
 *   { "moves": ["e7e5", "b8c6"], "hints": ["g1f3"], "failures": ["silent"], "delayMs": 0 }
 *
 * - `moves[n]` é o lance da CPU no n-ésimo lance dela na partida (contado pela
 *   posição pedida), então recarregar a página ou voltar um lance não muda a
 *   resposta. Passando do fim da lista, vale o último item.
 * - `hints[n]` é a dica para o n-ésimo lance da pessoa, do mesmo jeito.
 * - `failures[n]` é o defeito do n-ésimo motor criado na página: `load` (não
 *   carrega), `silent` (carrega e nunca responde a uma busca) ou `crash`
 *   (morre na primeira busca). Motores além da lista são sãos: "Tentar de
 *   novo" cria o motor seguinte.
 */

export type ScriptReply = string | ((fen: string) => string)
export type ScriptFailure = 'load' | 'silent' | 'crash'

export interface EngineScript {
  moves?: ScriptReply[]
  hints?: ScriptReply[]
  /** O defeito deste motor; sem ele, o motor responde. */
  failure?: ScriptFailure
  /** Atraso de cada resposta de busca, em ms. */
  delayMs?: number
}

/** O roteiro como vem do `localStorage`: a lista de defeitos vale para os motores criados em sequência. */
export interface StoredEngineScript {
  moves: string[]
  hints: string[]
  failures: ScriptFailure[]
  delayMs: number
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

/** Lê o valor da chave `pawnly-engine`. `null` se não for um roteiro. */
export function parseEngineScript(raw: string | null): StoredEngineScript | null {
  if (raw === null) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return null
  const script = parsed as Record<string, unknown>
  return {
    moves: strings(script.moves),
    hints: strings(script.hints),
    failures: strings(script.failures).filter(
      (item): item is ScriptFailure => item === 'load' || item === 'silent' || item === 'crash',
    ),
    delayMs: typeof script.delayMs === 'number' && script.delayMs > 0 ? script.delayMs : 0,
  }
}

/** Quantos meios-lances a posição já teve: o lance 1 das brancas é o 0. */
function plyOf(fen: string): number {
  const parts = fen.split(' ')
  const fullmove = Number(parts[5])
  return (Number.isFinite(fullmove) && fullmove > 0 ? fullmove - 1 : 0) * 2 + (parts[1] === 'b' ? 1 : 0)
}

export class ScriptedTransport implements UciTransport {
  /** Tudo o que o motor ouviu, na ordem: o teste confere a posição e o nível pedidos. */
  readonly sent: string[] = []
  private readonly script: EngineScript
  private lineListener: (line: string) => void = () => {}
  private errorListener: () => void = () => {}
  private fen = ''
  private pending: { timer: ReturnType<typeof setTimeout>; reply: string } | null = null
  private terminated = false

  constructor(script: EngineScript = {}) {
    this.script = script
  }

  post(line: string): void {
    if (this.terminated) return
    this.sent.push(line)
    if (line === 'uci') {
      if (this.script.failure === 'load') this.later(() => this.errorListener())
      else this.later(() => this.lineListener('uciok'))
    } else if (line === 'isready') {
      this.later(() => this.lineListener('readyok'))
    } else if (line.startsWith('position fen ')) {
      this.fen = line.slice('position fen '.length)
    } else if (line.startsWith('go ')) {
      this.search(line)
    } else if (line === 'stop') {
      this.flush()
    }
  }

  onLine(listener: (line: string) => void): void {
    this.lineListener = listener
  }

  onError(listener: () => void): void {
    this.errorListener = listener
  }

  terminate(): void {
    this.terminated = true
    if (this.pending !== null) clearTimeout(this.pending.timer)
    this.pending = null
  }

  private later(action: () => void): void {
    queueMicrotask(() => {
      if (!this.terminated) action()
    })
  }

  private search(go: string): void {
    if (this.script.failure === 'silent') return
    if (this.script.failure === 'crash') {
      this.later(() => this.errorListener())
      return
    }
    const replies = (go === hintGoCommand() ? this.script.hints : this.script.moves) ?? []
    const entry = replies[Math.min(Math.floor(plyOf(this.fen) / 2), replies.length - 1)]
    // Sem resposta no roteiro o motor fica mudo, e quem fala com ele desiste no tempo limite.
    if (entry === undefined) return
    const reply = typeof entry === 'function' ? entry(this.fen) : entry
    const delay = this.script.delayMs ?? 0
    if (delay <= 0) {
      this.later(() => this.lineListener(`bestmove ${reply}`))
      return
    }
    this.pending = { reply, timer: setTimeout(() => this.flush(), delay) }
  }

  /** Responde a busca em andamento agora: o tempo acabou ou chegou um `stop`. */
  private flush(): void {
    if (this.pending === null) return
    const { timer, reply } = this.pending
    clearTimeout(timer)
    this.pending = null
    this.lineListener(`bestmove ${reply}`)
  }
}
