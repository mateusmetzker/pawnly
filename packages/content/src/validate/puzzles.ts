import type { Puzzle } from '@pawnly/core'
import type { Violation } from '../types'

/**
 * Regras dos quebra-cabeças (design, "Regras de conteúdo", PUZ-07).
 *
 * STUB do S1: não há quebra-cabeça ainda e nada é conferido. O S3 é dono deste
 * arquivo e entrega as regras: FEN legal, todo lance de `solution` legal em
 * sequência, `goal` coerente com os temas, fonte e licença em todo item, ids
 * únicos, e as metas da v1 (34 por faixa de 100 pontos, de 500 a 2099).
 */
export function validatePuzzles(_puzzles: readonly Puzzle[]): Violation[] {
  return []
}
