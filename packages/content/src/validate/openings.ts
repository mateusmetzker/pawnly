import type { Opening } from '@pawnly/core'
import type { Violation } from '../types'

/**
 * Regras das aberturas (design, "Regras de conteúdo", N5 e N6).
 *
 * STUB do S1: não há abertura ainda e nada é conferido. O S4 é dono deste
 * arquivo e entrega as regras: linha inteira com todo `san` legal em
 * sequência, `why` que cita a casa de destino, a peça ou "roque", variações
 * iguais até o primeiro lance diferente (que é da CPU), nomes únicos, `tip`
 * até 80, 2 a 4 `keyIdeas`, `reviewedBy`, e as metas da v1.
 */
export function validateOpenings(_openings: readonly Opening[]): Violation[] {
  return []
}
