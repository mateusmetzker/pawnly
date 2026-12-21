import {
  legalMoves,
  type Move,
  OPENING_LIMITS,
  type Opening,
  type OpeningMove,
  type OpeningVariation,
  type PieceType,
  type Position,
  startPosition,
  toneProblem,
  trySan,
} from '@pawnly/core'
import type { Violation } from '../types'

/**
 * Regras das aberturas (design, "Regras de conteúdo", N5 e N6). Três funções:
 *
 * - `validateOpenings`: as regras. Qualquer violação impede o conteúdo de
 *   carregar (`loadContent`).
 * - `openingWarnings`: avisos de coerência entre a explicação e o lance (N5).
 *   São heurísticas sobre o texto, por isso não impedem a carga; um teste cobra
 *   que o conteúdo do repositório não tenha nenhum.
 * - `openingGoals`: as metas da v1, cobradas por teste sobre o conteúdo real.
 */

/** Metas da v1: 6 aberturas, 3 variações ou mais cada, linhas de 6 a 12 lances da pessoa. */
export const OPENING_GOALS = { openings: 6, variations: 3, minPersonMoves: 6, maxPersonMoves: 12 } as const

const PIECE_NAMES: Readonly<Record<PieceType, readonly string[]>> = {
  p: ['peão', 'peões'],
  n: ['cavalo', 'cavalos'],
  b: ['bispo', 'bispos'],
  r: ['torre', 'torres'],
  q: ['dama', 'damas'],
  k: ['rei', 'reis'],
}

/** Letra PT-BR de cada peça, como a tela escreve os lances. */
const PT_TO_EN: Readonly<Record<string, string>> = { C: 'N', B: 'B', T: 'R', D: 'Q', R: 'K' }

const BEFORE = '(?<![\\p{L}\\p{N}])'
const AFTER = '(?![\\p{L}\\p{N}])'
/** Lance de peça com letra inglesa que não existe em PT-BR: `Nf3`, `Qxd8`, `Kd1`. */
const ENGLISH_MOVE = new RegExp(`${BEFORE}[NQK][a-h]?[1-8]?x?[a-h][1-8]${AFTER}`, 'u')
/** Lance de peça em PT-BR (`Cf3`, `Bxc6`, `Tad1`) ou roque. */
const PT_MOVE = new RegExp(`${BEFORE}(?:([CBTDR])([a-h]?[1-8]?x?[a-h][1-8])|O-O-O|O-O)${AFTER}`, 'gu')
/** "vai a c5", "recua para b3", "chega a f5": a casa é o destino do lance. */
const GOES_TO = new RegExp(
  `${BEFORE}(?:vai|salta|chega|recua|avança|volta)\\s+(?:a|à|para|até)\\s+([a-h][1-8])${AFTER}`,
  'giu',
)
/** "captura em d5", "retoma em c6": o lance é uma captura nessa casa. */
const TAKES_ON = new RegExp(`${BEFORE}(?:captura|recaptura|retoma)\\s+em\\s+([a-h][1-8])${AFTER}`, 'giu')
/** A explicação que começa pela peça: "O cavalo salta...", "A dama vai...". */
const SUBJECT = new RegExp(`^(?:O|A)\\s+(${Object.values(PIECE_NAMES).flat().join('|')})${AFTER}`, 'iu')

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Diz se o texto tem a palavra inteira. Sem diferenciar maiúsculas, a não ser que `exact`. */
function hasWord(text: string, word: string, exact = false): boolean {
  return new RegExp(`${BEFORE}${escapeRegExp(word)}${AFTER}`, exact ? 'u' : 'iu').test(text)
}

function bare(san: string): string {
  return san.replace(/[+#]+$/, '')
}

/** O lance como aparece nas mensagens: `3...Bc5`, `4.c3`. */
function label(index: number, san: string): string {
  return `${Math.floor(index / 2) + 1}${index % 2 === 0 ? '.' : '...'}${san}`
}

function isCastle(move: Move): boolean {
  return move.kind === 'castle_king' || move.kind === 'castle_queen'
}

function isCapture(move: Move): boolean {
  return move.kind === 'capture' || move.kind === 'en_passant'
}

interface Played {
  index: number
  node: OpeningMove
  move: Move
  before: Position
  after: Position
}

/** Joga a linha desde a posição inicial. Para no primeiro lance ilegal e diz o índice dele. */
function playLine(variation: OpeningVariation): { played: Played[]; illegalAt: number | null } {
  const played: Played[] = []
  let position = startPosition()
  for (const [index, node] of variation.line.entries()) {
    const result = trySan(position, node.san)
    if (!result.ok) return { played, illegalAt: index }
    played.push({ index, node, move: result.move, before: position, after: result.pos })
    position = result.pos
  }
  return { played, illegalAt: null }
}

/** A explicação cita a casa de destino do lance, a peça movida ou, no roque, o próprio roque. */
function citesMove(why: string, move: Move): boolean {
  if (hasWord(why, move.to)) return true
  if (isCastle(move)) return hasWord(why, 'roque') || hasWord(why, 'rei') || hasWord(why, 'torre')
  return PIECE_NAMES[move.piece].some((name) => hasWord(why, name))
}

function duplicates(values: readonly string[]): string[] {
  const seen = new Set<string>()
  const repeated = new Set<string>()
  for (const value of values) {
    if (seen.has(value)) repeated.add(value)
    seen.add(value)
  }
  return [...repeated]
}

/**
 * As regras de conteúdo das aberturas. Lista vazia quer dizer conteúdo válido.
 *
 * - ids e nomes únicos, entre as aberturas e entre as variações de cada uma;
 * - peso positivo; `tip` até 80 caracteres, sem ponto no fim (é o fim da frase
 *   do Pip, MAS-05); 2 a 4 ideias-chave; `reviewedBy` preenchido (OPN-09);
 * - cada variação é uma linha inteira: todo `san` é legal em sequência desde a
 *   posição inicial e está escrito na forma canônica, com letras inglesas;
 * - todo `why` tem de 1 a 280 caracteres (OPN-04, OPN-06) e cita a casa de
 *   destino do lance, a peça movida ou o roque (N5);
 * - os textos usam a notação PT-BR (C, B, T, D, R), nunca a inglesa, e não têm
 *   culpa, ameaça nem urgência;
 * - duas variações da mesma abertura são iguais até o primeiro lance
 *   diferente, e esse lance é sempre da CPU (DA-17).
 */
export function validateOpenings(openings: readonly Opening[]): Violation[] {
  const violations: Violation[] = []
  const add = (where: string, rule: string, message: string) => violations.push({ where, rule, message })

  for (const id of duplicates(openings.map((opening) => opening.id))) {
    add(id, 'opening.duplicate_id', 'id repetido entre as aberturas')
  }
  for (const name of duplicates(openings.map((opening) => opening.name.toLowerCase()))) {
    add(name, 'opening.duplicate_name', 'nome repetido entre as aberturas')
  }

  for (const opening of openings) {
    for (const id of duplicates(opening.variations.map((variation) => variation.id))) {
      add(`${opening.id}/${id}`, 'variation.duplicate_id', 'id repetido entre as variações da abertura')
    }
    for (const name of duplicates(opening.variations.map((variation) => variation.name.toLowerCase()))) {
      add(`${opening.id}/${name}`, 'variation.duplicate_name', 'nome repetido entre as variações da abertura')
    }
    checkText(add, opening.id, 'summary', opening.summary)

    for (const variation of opening.variations) {
      const where = `${opening.id}/${variation.id}`
      if (!Number.isFinite(variation.weight) || variation.weight <= 0) {
        add(where, 'variation.weight', `peso ${variation.weight}; o peso é um número maior que zero`)
      }
      if (variation.tip.trim() === '' || variation.tip.length > OPENING_LIMITS.tip) {
        add(where, 'variation.tip_length', `tip com ${variation.tip.length} caracteres (de 1 a ${OPENING_LIMITS.tip})`)
      }
      if (/[.!?]/.test(variation.tip)) {
        add(where, 'variation.tip_sentence', 'tip é o fim de uma frase só: sem ponto, exclamação ou interrogação')
      }
      const ideas = variation.keyIdeas.length
      if (ideas < OPENING_LIMITS.minKeyIdeas || ideas > OPENING_LIMITS.maxKeyIdeas) {
        add(
          where,
          'variation.key_ideas',
          `${ideas} ideias-chave; o certo é de ${OPENING_LIMITS.minKeyIdeas} a ${OPENING_LIMITS.maxKeyIdeas}`,
        )
      }
      if (variation.keyIdeas.some((idea) => idea.trim() === '')) {
        add(where, 'variation.key_ideas', 'ideia-chave vazia')
      }
      if (variation.reviewedBy.trim() === '') add(where, 'variation.reviewed_by', 'falta dizer quem revisou a linha')
      checkText(add, where, 'tip', variation.tip)
      for (const idea of variation.keyIdeas) checkText(add, where, 'keyIdeas', idea)

      const { played, illegalAt } = playLine(variation)
      if (illegalAt !== null) {
        const san = variation.line[illegalAt]?.san ?? ''
        add(`${where}#${illegalAt + 1}`, 'line.illegal_move', `${label(illegalAt, san)} não é legal na posição`)
      }
      for (const { index, node, move } of played) {
        const at = `${where}#${index + 1}`
        const shown = label(index, node.san)
        if (node.san !== move.san) add(at, 'line.san_not_canonical', `${shown} se escreve ${move.san}`)
        if (node.why.trim() === '') add(at, 'why.empty', `${shown} não tem explicação`)
        if (node.why.length > OPENING_LIMITS.why) {
          add(at, 'why.long', `explicação de ${shown} com ${node.why.length} caracteres (até ${OPENING_LIMITS.why})`)
        }
        if (!citesMove(node.why, move)) {
          add(at, 'why.no_reference', `a explicação de ${shown} não cita a casa ${move.to}, a peça movida nem o roque`)
        }
        checkText(add, at, 'why', node.why)
      }
    }

    checkDivergence(add, opening)
  }
  return violations
}

type Add = (where: string, rule: string, message: string) => void

/** Regras de todo texto de abertura: notação PT-BR e tom. */
function checkText(add: Add, where: string, field: string, text: string): void {
  const english = ENGLISH_MOVE.exec(text)
  if (english) {
    add(where, 'text.english_notation', `${field} cita "${english[0]}" com letra inglesa; a notação é C, B, T, D, R`)
  }
  const tone = toneProblem(text)
  if (tone) add(where, 'text.tone', `${field} tem ${tone}`)
}

/** DA-17: duas variações se separam num lance, e esse lance é da CPU. */
function checkDivergence(add: Add, opening: Opening): void {
  const lines = opening.variations.map((variation) => variation.line.map((node) => bare(node.san)))
  for (let a = 0; a < lines.length; a++) {
    for (let b = a + 1; b < lines.length; b++) {
      const first = lines[a] as string[]
      const second = lines[b] as string[]
      const where = `${opening.id}/${opening.variations[a]?.id}+${opening.variations[b]?.id}`
      const length = Math.min(first.length, second.length)
      let split = 0
      while (split < length && first[split] === second[split]) split++
      if (split === length) {
        add(where, 'variation.no_divergence', 'uma linha é igual à outra ou é o começo dela')
        continue
      }
      const whiteMoves = split % 2 === 0
      if (whiteMoves === (opening.color === 'white')) {
        add(
          where,
          'variation.person_diverges',
          `as linhas se separam em ${label(split, first[split] as string)}, que é lance da pessoa; quem varia é a CPU`,
        )
      }
    }
  }
}

/** Os lances de peça citados num texto, já em SAN inglês e sem marca de xeque. */
function citedMoves(text: string): { shown: string; san: string }[] {
  const cited: { shown: string; san: string }[] = []
  for (const match of text.matchAll(PT_MOVE)) {
    const [shown, letter, rest] = match
    cited.push({ shown, san: letter && rest ? `${PT_TO_EN[letter]}${rest}` : shown })
  }
  return cited
}

/**
 * Avisos de coerência entre a explicação e o lance (N5). Cada um aponta um
 * texto que provavelmente fala de outro lance:
 *
 * - `why.subject_piece`: a explicação começa por uma peça que não é a movida;
 * - `why.wrong_square`: "vai a", "recua para", "captura em" com uma casa que
 *   não é a de destino;
 * - `why.not_a_capture`: "captura em" ou "retoma em" num lance que não captura;
 * - `why.unknown_move`: cita um lance de peça que não está no repertório da
 *   abertura nem é possível antes ou depois do lance explicado;
 * - `why.other_variation`: cita o nome de outra variação da mesma abertura;
 * - `why.repeated`: a mesma explicação em dois lances da linha;
 * - `key_idea.unknown_move`: a ideia-chave cita um lance que a linha não tem.
 */
export function openingWarnings(openings: readonly Opening[]): Violation[] {
  const warnings: Violation[] = []
  const add = (where: string, rule: string, message: string) => warnings.push({ where, rule, message })

  for (const opening of openings) {
    const lines = opening.variations.map((variation) => ({ variation, ...playLine(variation) }))
    const repertoire = new Set(lines.flatMap(({ played }) => played.map(({ move }) => bare(move.san))))

    for (const { variation, played } of lines) {
      const where = `${opening.id}/${variation.id}`
      const others = opening.variations.filter((other) => other.id !== variation.id)
      const own = new Set(played.map(({ move }) => bare(move.san)))
      const texts = new Map<string, number>()

      for (const { index, node, move, before, after } of played) {
        const at = `${where}#${index + 1}`
        const shown = label(index, node.san)

        const subject = SUBJECT.exec(node.why)?.[1]?.toLowerCase()
        const moved = isCastle(move) ? [...PIECE_NAMES.k, ...PIECE_NAMES.r] : PIECE_NAMES[move.piece]
        if (subject !== undefined && !moved.includes(subject)) {
          add(at, 'why.subject_piece', `a explicação de ${shown} começa por "${subject}", que não é a peça movida`)
        }

        for (const match of node.why.matchAll(GOES_TO)) {
          if (match[1] !== move.to) {
            add(at, 'why.wrong_square', `"${match[0]}" na explicação de ${shown}, que vai a ${move.to}`)
          }
        }
        for (const match of node.why.matchAll(TAKES_ON)) {
          if (!isCapture(move)) add(at, 'why.not_a_capture', `"${match[0]}" na explicação de ${shown}, que não captura`)
          else if (match[1] !== move.to) {
            add(at, 'why.wrong_square', `"${match[0]}" na explicação de ${shown}, que captura em ${move.to}`)
          }
        }

        const around = new Set([...legalMoves(before), ...legalMoves(after)].map((legal) => bare(legal.san)))
        for (const cited of citedMoves(node.why)) {
          if (!repertoire.has(cited.san) && !around.has(cited.san)) {
            add(at, 'why.unknown_move', `a explicação de ${shown} cita ${cited.shown}, que não é possível aqui`)
          }
        }

        for (const other of others) {
          if (hasWord(node.why, other.name, true)) {
            add(at, 'why.other_variation', `a explicação de ${shown} cita a variação "${other.name}"`)
          }
        }

        const repeatedAt = texts.get(node.why)
        if (repeatedAt !== undefined) {
          add(at, 'why.repeated', `${shown} tem a mesma explicação do lance ${repeatedAt + 1} da linha`)
        }
        texts.set(node.why, index)
      }

      for (const idea of variation.keyIdeas) {
        for (const cited of citedMoves(idea)) {
          if (!own.has(cited.san)) {
            add(where, 'key_idea.unknown_move', `a ideia-chave cita ${cited.shown}, que a linha não tem`)
          }
        }
      }
    }
  }
  return warnings
}

/** As metas da v1 que o conteúdo do repositório precisa cumprir. */
export function openingGoals(openings: readonly Opening[]): Violation[] {
  const missing: Violation[] = []
  if (openings.length < OPENING_GOALS.openings) {
    missing.push({
      where: 'openings',
      rule: 'goal.openings',
      message: `${openings.length} aberturas; a meta é ${OPENING_GOALS.openings} ou mais`,
    })
  }
  for (const opening of openings) {
    if (opening.variations.length < OPENING_GOALS.variations) {
      missing.push({
        where: opening.id,
        rule: 'goal.variations',
        message: `${opening.variations.length} variações; a meta é ${OPENING_GOALS.variations} ou mais`,
      })
    }
    for (const variation of opening.variations) {
      const own = variation.line.filter((_, index) => (index % 2 === 0) === (opening.color === 'white')).length
      if (own < OPENING_GOALS.minPersonMoves || own > OPENING_GOALS.maxPersonMoves) {
        missing.push({
          where: `${opening.id}/${variation.id}`,
          rule: 'goal.line_length',
          message: `${own} lances da pessoa; a meta é de ${OPENING_GOALS.minPersonMoves} a ${OPENING_GOALS.maxPersonMoves}`,
        })
      }
    }
  }
  return missing
}
