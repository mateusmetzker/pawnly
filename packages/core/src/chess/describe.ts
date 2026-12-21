import texts from '../i18n/pt-BR.json' with { type: 'json' }
import type { Move } from './position'

function fill(template: string, params: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => params[name] ?? whole)
}

/**
 * O lance em uma frase, para leitores de tela (UI-05): "Cavalo de g1 para f3".
 * Captura, roque, promoção, xeque e xeque-mate têm frase própria.
 */
export function describeMove(move: Move): string {
  const t = texts.move
  let phrase: string
  if (move.kind === 'castle_king') {
    phrase = t.castleKing
  } else if (move.kind === 'castle_queen') {
    phrase = t.castleQueen
  } else if (move.kind === 'en_passant') {
    phrase = fill(t.enPassant, { from: move.from, to: move.to })
  } else if (move.captured) {
    phrase = fill(t.capture, {
      piece: texts.piece[move.piece],
      from: move.from,
      target: texts.pieceOf[move.captured],
      to: move.to,
    })
  } else {
    phrase = fill(t.plain, { piece: texts.piece[move.piece], from: move.from, to: move.to })
  }
  if (move.promotion) phrase = fill(t.promotion, { base: phrase, piece: texts.piece[move.promotion] })
  if (move.mate) return fill(t.mate, { base: phrase })
  if (move.check) return fill(t.check, { base: phrase })
  return phrase
}
