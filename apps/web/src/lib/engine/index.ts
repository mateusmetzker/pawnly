/**
 * O motor de xadrez da partida contra o computador (PLY-01, PLY-03, PLY-07,
 * PLY-09): fala UCI com o Stockfish num Web Worker, com tempo limite.
 *
 * A tela pede um motor a `createEngine()` quando abre e outro a cada "Tentar
 * de novo". O Stockfish é um componente GPL-3.0 separado: só é falado por UCI,
 * atrás da interface `Engine` (docs/third-party/stockfish.md).
 */
import { parseEngineScript, ScriptedTransport } from './scripted'
import type { Engine } from './types'
import { UciEngine, type UciTransport } from './uci'
import { WorkerTransport } from './worker'

export {
  type EngineScript,
  parseEngineScript,
  ScriptedTransport,
  type ScriptFailure,
  type ScriptReply,
  type StoredEngineScript,
} from './scripted'
export { type BestMoveRequest, type Engine, EngineError, type EngineFailure, type HintRequest } from './types'
export { UciEngine, type UciEngineOptions, type UciTransport } from './uci'
export { WorkerTransport } from './worker'

/** Onde o build serve os arquivos do motor (copiados por `scripts/copy-engine.mjs`). */
export const ENGINE_URL = '/engine/stockfish-19-lite-single.js'

/** A chave do `localStorage` que troca o motor pelo roteirizado, só na imagem do e2e. */
export const FAKE_ENGINE_KEY = 'pawnly-engine'

/** A imagem do e2e é construída com `VITE_ALLOW_FAKE_ENGINE=1`; a da stack no ar, não. */
export const FAKE_ENGINE_ALLOWED = import.meta.env.VITE_ALLOW_FAKE_ENGINE === '1'

/** Quantos motores roteirizados esta página já criou: escolhe o defeito de cada um no roteiro. */
let scriptedCount = 0

function readKey(): string | null {
  try {
    return localStorage.getItem(FAKE_ENGINE_KEY)
  } catch {
    return null
  }
}

/**
 * O transporte do motor: o Stockfish no worker ou, só quando o build permite
 * e a chave `pawnly-engine` traz um roteiro, o motor roteirizado do e2e.
 */
export function chooseTransport(allowFake: boolean = FAKE_ENGINE_ALLOWED): UciTransport {
  const script = allowFake ? parseEngineScript(readKey()) : null
  if (script === null) return new WorkerTransport(ENGINE_URL)
  const { failures, ...rest } = script
  const failure = failures[scriptedCount++]
  return new ScriptedTransport(failure === undefined ? rest : { ...rest, failure })
}

let factory: (() => Engine) | null = null

/** Troca o motor que `createEngine` entrega (testes de tela). `null` volta ao de verdade. */
export function setEngineFactory(next: (() => Engine) | null): void {
  factory = next
}

/** Um motor novo, ainda por carregar: chame `init()` ao abrir a tela e `dispose()` ao sair. */
export function createEngine(): Engine {
  return factory ? factory() : new UciEngine(chooseTransport())
}
