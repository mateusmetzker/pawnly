import levels from './levels.json' with { type: 'json' }

export interface CpuLevel {
  /** 1 a 8. */
  level: number
  name: string
  /** Rating aproximado, na escala dos motores (não é rating FIDE). */
  rating: number
  /** Como o rating aparece na tela: `~1500`, `3000+`. */
  label: string
  /** Opção UCI `UCI_Elo` (o motor aceita de 1320 a 3190), ou `null` quando vale `Skill Level`. */
  elo: number | null
  /** Opção UCI `Skill Level`, de 0 a 20; sem efeito quando há `elo`. */
  skill: number
  /** Profundidade máxima; `null` deixa o motor limitar a força só pelo `elo`. */
  depth: number | null
  /** Tempo máximo de busca, em ms. */
  movetime: number
}

/**
 * Os 8 adversários (Q-F), escolhidos pelo rating aproximado (RAT-01). O número de 1 a 8 é o que o
 * log de eventos guarda. Abaixo de 1320 o motor não calibra: os ratings de 1 e 2 são estimativa.
 * O app Flutter lê o mesmo JSON.
 */
export const LEVELS: readonly CpuLevel[] = levels

export function levelInfo(level: number): CpuLevel {
  const found = LEVELS.find((item) => item.level === level)
  if (!found) throw new Error(`nível fora de 1..8: ${level}`)
  return found
}

/** O comando UCI de busca do nível: o motor para no que vier primeiro, profundidade ou tempo. */
export function goCommand(level: number): string {
  const { depth, movetime } = levelInfo(level)
  return depth === null ? `go movetime ${movetime}` : `go depth ${depth} movetime ${movetime}`
}

/**
 * As opções UCI do nível, enviadas antes de cada busca: o motor lembra a anterior, então a força
 * limitada é sempre ligada ou desligada.
 */
export function engineOptions(level: number): string[] {
  const { elo, skill } = levelInfo(level)
  return elo === null
    ? ['setoption name UCI_LimitStrength value false', `setoption name Skill Level value ${skill}`]
    : ['setoption name UCI_LimitStrength value true', `setoption name UCI_Elo value ${elo}`]
}

/** A busca da dica (PLY-07): o motor em força máxima, até a profundidade 12 ou 1 segundo. */
export const HINT_SEARCH = { skill: 20, depth: 12, movetime: 1000 } as const

export const HINT_OPTIONS: readonly string[] = [
  'setoption name UCI_LimitStrength value false',
  `setoption name Skill Level value ${HINT_SEARCH.skill}`,
]

export function hintGoCommand(): string {
  return `go depth ${HINT_SEARCH.depth} movetime ${HINT_SEARCH.movetime}`
}

/** Sem carregar ou sem responder por este tempo, o motor falhou e a tela oferece "Tentar de novo" (PLY-09). */
export const ENGINE_TIMEOUT_MS = 15_000

/** Folga depois do tempo máximo do nível: passando dela, quem fala com o motor manda `stop`. */
export const ENGINE_STOP_GRACE_MS = 1500
