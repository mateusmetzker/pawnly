import { legalMoves, type Move, type Position } from './position'

export type TypedMoveResult = { ok: true; move: Move } | { ok: false; reason: 'unreadable' | 'illegal' }

const PT_LETTER: Readonly<Record<string, string>> = { n: 'C', b: 'B', r: 'T', q: 'D', k: 'R' }
const EN_LETTER: Readonly<Record<string, string>> = { n: 'N', b: 'B', r: 'R', q: 'Q', k: 'K' }

/** Tira o que não muda o lance: espaços, `x`, `-`, `=`, `+`, `#`, `!`, `?` e `e.p.`. */
function strip(text: string): string {
  return text
    .trim()
    .replace(/e\.p\.?/gi, '')
    .replace(/[\s\-x×:=+#!?.]/g, '')
}

/** As formas de escrever o lance com um alfabeto de peças, já sem enfeites. */
function sanForms(move: Move, letters: Readonly<Record<string, string>>): string[] {
  if (move.kind === 'castle_king') return ['OO', '00']
  if (move.kind === 'castle_queen') return ['OOO', '000']
  const promotion = move.promotion ? (letters[move.promotion] as string) : ''
  if (move.piece === 'p') {
    const forms = [`${move.to}${promotion}`]
    if (move.captured || move.kind === 'en_passant') {
      forms.length = 0
      forms.push(`${move.from[0]}${move.to}${promotion}`, `${move.from}${move.to}${promotion}`)
    }
    return forms
  }
  const letter = letters[move.piece] as string
  return [
    `${letter}${move.to}`,
    `${letter}${move.from[0]}${move.to}`,
    `${letter}${move.from[1]}${move.to}`,
    `${letter}${move.from}${move.to}`,
  ]
}

function coordinateForms(move: Move): string[] {
  if (!move.promotion) return [`${move.from}${move.to}`]
  return [
    `${move.from}${move.to}${move.promotion}`,
    `${move.from}${move.to}${(PT_LETTER[move.promotion] as string).toLowerCase()}`,
  ]
}

const SAN_SHAPE = /^[KQRBNCTD]?[a-h]?[1-8]?[a-h][1-8][QRBNCTD]?$/i
const COORDINATE_SHAPE = /^[a-h][1-8][a-h][1-8][qrbncdt]?$/i
const CASTLE_SHAPE = /^[o0]{2,3}$/i

/**
 * Lê um lance digitado (UI-05). Aceita notação algébrica com letras PT-BR
 * (`Cf3`, `Txe1`, `e8=D`), com letras inglesas (`Nf3`, `Rxe1`, `e8=Q`),
 * coordenadas (`g1f3`, `g1-f3`) e roque (`O-O`, `0-0-0`). Maiúscula e
 * minúscula tanto faz quando só um lance legal serve.
 *
 * Na colisão de letras, PT-BR vem primeiro: `Rd1` é o Rei em d1 e, se esse
 * lance não for legal, a Torre (Rook) em d1.
 *
 * Não muda a posição: quem joga o lance é `tryMove`.
 */
export function parseTypedMove(input: string, pos: Position): TypedMoveResult {
  const typed = strip(input)
  if (typed === '') return { ok: false, reason: 'unreadable' }
  const readable = SAN_SHAPE.test(typed) || COORDINATE_SHAPE.test(typed) || CASTLE_SHAPE.test(typed)
  if (!readable) return { ok: false, reason: 'unreadable' }

  const moves = legalMoves(pos)
  const lower = typed.toLowerCase()
  const passes: ((move: Move) => boolean)[] = [
    (move) => sanForms(move, PT_LETTER).includes(typed),
    (move) => sanForms(move, EN_LETTER).includes(typed),
    (move) => coordinateForms(move).includes(lower),
    (move) => sanForms(move, PT_LETTER).some((form) => form.toLowerCase() === lower),
    (move) => sanForms(move, EN_LETTER).some((form) => form.toLowerCase() === lower),
  ]
  for (const matches of passes) {
    const found = moves.filter(matches)
    if (found.length === 1) return { ok: true, move: found[0] as Move }
    // Mais de um lance com a mesma escrita (ex.: dois cavalos chegam à casa): falta dizer qual.
    if (found.length > 1) return { ok: false, reason: 'unreadable' }
  }
  return { ok: false, reason: 'illegal' }
}
