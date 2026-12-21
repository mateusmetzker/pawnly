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
