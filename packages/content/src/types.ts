import type { Lesson, Opening, Puzzle, Roadmap, Trail } from '@pawnly/core'

/** Todo o conteúdo, já validado e em memória. */
export interface Content {
  trail: Trail
  /** Lições por id. A ordem é a da trilha. */
  lessons: Record<string, Lesson>
  /** Aberturas, na ordem dos arquivos de `data/openings/`. */
  openings: Opening[]
  /** Quebra-cabeças de todos os arquivos de `data/puzzles/`. */
  puzzles: Puzzle[]
  /** `roadmap.json`; só falta em conteúdo de teste. */
  roadmap?: Roadmap
}

/** Uma regra de conteúdo quebrada: onde e o quê. */
export interface Violation {
  /** Arquivo ou item, ex.: `lessons/o-cavalo.json` ou `o-cavalo#2`. */
  where: string
  /** Código estável da regra, ex.: `step.expected_illegal`. */
  rule: string
  message: string
}

export class ContentError extends Error {
  readonly violations: Violation[]
  constructor(violations: Violation[]) {
    super(
      `conteúdo inválido (${violations.length}):\n${violations
        .slice(0, 20)
        .map((v) => `- ${v.where}: ${v.rule}: ${v.message}`)
        .join('\n')}`,
    )
    this.name = 'ContentError'
    this.violations = violations
  }
}
