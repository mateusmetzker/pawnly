import levels from './levels.json' with { type: 'json' }

export interface CpuLevel {
  /** 1 a 8. */
  level: number
  name: string
  /** Opção UCI `Skill Level`, de 0 a 20. */
  skill: number
  depth: number
  /** Tempo máximo de busca, em ms. */
  movetime: number
}

/** Os 8 níveis da CPU (Q-F), com os mesmos nomes dos níveis da pessoa (DA-02). O app Flutter lê o mesmo JSON. */
export const LEVELS: readonly CpuLevel[] = levels

export function levelInfo(level: number): CpuLevel {
  const found = LEVELS.find((item) => item.level === level)
  if (!found) throw new Error(`nível fora de 1..8: ${level}`)
  return found
}

/** O comando UCI de busca do nível: o motor para no que vier primeiro, profundidade ou tempo. */
export function goCommand(level: number): string {
  const { depth, movetime } = levelInfo(level)
  return `go depth ${depth} movetime ${movetime}`
}

/** A busca da dica (PLY-07): o motor em força máxima, até a profundidade 12 ou 1 segundo. */
export const HINT_SEARCH: Readonly<Pick<CpuLevel, 'skill' | 'depth' | 'movetime'>> = {
  skill: 20,
  depth: 12,
  movetime: 1000,
}

export function hintGoCommand(): string {
  return `go depth ${HINT_SEARCH.depth} movetime ${HINT_SEARCH.movetime}`
}

/** Sem carregar ou sem responder por este tempo, o motor falhou e a tela oferece "Tentar de novo" (PLY-09). */
export const ENGINE_TIMEOUT_MS = 15_000

/** Folga depois do tempo máximo do nível: passando dela, quem fala com o motor manda `stop`. */
export const ENGINE_STOP_GRACE_MS = 1500
