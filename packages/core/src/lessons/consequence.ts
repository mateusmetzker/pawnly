/**
 * O que acontece se o lance errado for jogado: a melhor resposta imediata do adversário, pelas
 * regras. Sem motor: mate em um, captura da peça que andou ou captura que ganha material.
 */
import { legalMoves, type Move, type PieceType, type Position, tryUci } from '../chess/position'

const VALUE: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }

export type Consequence =
  | { kind: 'illegal' }
  | { kind: 'mate' | 'captured' | 'loses'; played: Move; after: Position; reply: Move; final: Position }
  | { kind: 'quiet'; played: Move; after: Position }

export function consequenceOf(pos: Position, uci: string): Consequence {
  const first = tryUci(pos, uci)
  if (!first.ok) return { kind: 'illegal' }
  const { pos: after, move: played } = first
  const replies = legalMoves(after)
  const gain = (m: Move) => (m.captured ? VALUE[m.captured] : 0)
  const cheapest = (list: Move[]) =>
    [...list].sort((a, b) => gain(b) - gain(a) || VALUE[a.piece] - VALUE[b.piece] || a.uci.localeCompare(b.uci))[0]

  const mate = replies.find((m) => m.mate)
  const onMoved = cheapest(replies.filter((m) => m.captured && m.to === played.to))
  // Uma captura em outra casa só conta quando vale mais que a peça que a faz.
  const elsewhere = cheapest(replies.filter((m) => gain(m) > VALUE[m.piece] && m.to !== played.to))
  const reply = mate ?? onMoved ?? elsewhere
  if (!reply) return { kind: 'quiet', played, after }
  const done = tryUci(after, reply.uci)
  if (!done.ok) return { kind: 'quiet', played, after }
  const kind = mate ? 'mate' : reply === onMoved ? 'captured' : 'loses'
  return { kind, played, after, reply, final: done.pos }
}
