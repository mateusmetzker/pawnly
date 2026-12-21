import { type Position, parseTypedMove } from '@pawnly/core'

/** O lance digitado em UCI, ou `null` quando não é um lance legal. */
export function readTyped(text: string, position: Position): string | null {
  const typed = parseTypedMove(text, position)
  return typed.ok ? typed.move.uci : null
}
