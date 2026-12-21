import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type Lesson, lessonStates, type ProgressState, type Trail } from '@pawnly/core'
import { beforeAll, describe, expect, it } from 'vitest'
import { DATA_DIR, loadContent } from '../load'
import type { Content } from '../types'
import { LESSON_GOALS, validateLessonGoals } from './lessons'
import {
  AUTO_REVIEW,
  type LessonReview,
  readLessonReviews,
  type StepReview,
  validateLessonReviews,
} from './lessons-review'

const INSTRUCTION = 'Ande duas casas. Leve o peão de e2 para e4.'
const STEP = {
  fen: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1',
  instruction: INSTRUCTION,
  expected: ['e2e4'],
  hint: 'Duas casas à frente.',
  success: 'Isso!',
}

function lesson(id: string, overrides: Partial<Lesson> = {}): Lesson {
  return { id, title: `Lição ${id}`, minutes: 3, icon: 'pawn', steps: [STEP, STEP, STEP, STEP], ...overrides }
}

/** Uma trilha de teste com `sizes` lições em cada nível, na ordem dos níveis de verdade. */
function trailOf(sizes: readonly number[]): { trail: Trail; lessons: Lesson[] } {
  const ids = ['iniciante', 'intermediario', 'avancado'] as const
  const titles = ['Iniciante', 'Intermediário', 'Avançado']
  const lessons: Lesson[] = []
  const levels = sizes.map((size, at) => {
    const own = Array.from({ length: size }, (_, index) => lesson(`${ids[at]}-${index + 1}`))
    lessons.push(...own)
    return { id: ids[at] as (typeof ids)[number], title: titles[at] as string, lessons: own.map((item) => item.id) }
  })
  return { trail: { levels }, lessons }
}

function goalRules(trail: Trail, lessons: readonly Lesson[]): string[] {
  return validateLessonGoals(trail, lessons).map((violation) => violation.rule)
}

interface StepInput {
  fen: string
  expected: string | string[]
  review: StepReview
  instruction?: string
  hint?: string
  success?: string
}

/** As regras quebradas por uma lição de teste com estes passos e esta revisão. */
function reviewRules(...steps: StepInput[]): string[] {
  const item = lesson('x', {
    steps: steps.map((step) => ({
      fen: step.fen,
      instruction: step.instruction ?? 'Um lance só. Jogue com calma.',
      expected: [step.expected].flat(),
      hint: step.hint ?? 'Olhe de novo.',
      success: step.success ?? 'Isso!',
    })),
  })
  const review: LessonReview = { reviewedBy: AUTO_REVIEW, steps: steps.map((step) => step.review) }
  return validateLessonReviews([item], { x: review }).map((violation) => violation.rule)
}

const FORK = 'r3k3/8/8/3N4/8/8/5PPP/6K1 w - - 0 1'
const CORRIDOR = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1'
const PAWN_TAKES = '7k/8/8/3p4/4P3/3K4/8/8 w - - 0 1'

describe('a trilha de verdade', () => {
  let content: Content
  let lessons: Lesson[]
  beforeAll(() => {
    content = loadContent()
    lessons = Object.values(content.lessons)
  })

  it('LES-01 a trilha tem os três níveis, na ordem Iniciante, Intermediário e Avançado', () => {
    expect(content.trail.levels.map((level) => [level.id, level.title])).toEqual([
      ['iniciante', 'Iniciante'],
      ['intermediario', 'Intermediário'],
      ['avancado', 'Avançado'],
    ])
  })

  it('LES-01 a trilha cumpre as metas da v1: 30 lições ou mais, 8 ou mais por nível, 4 a 8 passos em cada', () => {
    expect(validateLessonGoals(content.trail, lessons)).toEqual([])
    expect(lessons.length).toBeGreaterThanOrEqual(30)
    for (const level of content.trail.levels) expect(level.lessons.length, level.id).toBeGreaterThanOrEqual(8)
    for (const item of lessons) {
      expect(item.steps.length, item.id).toBeGreaterThanOrEqual(4)
      expect(item.steps.length, item.id).toBeLessThanOrEqual(8)
    }
  })

  it('LES-01 a trilha entrega as 36 lições que a tela aprovada anuncia, 12 em cada nível', () => {
    expect(content.trail.levels.map((level) => level.lessons.length)).toEqual([12, 12, 12])
    expect(lessons).toHaveLength(36)
  })

  it('LES-01 toda lição tem título próprio e minutos estimados que combinam com os passos', () => {
    const titles = lessons.map((item) => item.title.toLocaleLowerCase('pt-BR'))
    expect(new Set(titles).size).toBe(titles.length)
    for (const item of lessons) {
      expect(item.minutes, item.id).toBeGreaterThanOrEqual(Math.ceil(item.steps.length / 2))
      expect(item.minutes, item.id).toBeLessThanOrEqual(item.steps.length * 2)
    }
  })

  it('LES-06 a sequência de desbloqueio é uma fila só: cada lição bloqueada pede a anterior, do começo ao fim', () => {
    const order = content.trail.levels.flatMap((level) => level.lessons)
    const trail = {
      levels: content.trail.levels.map((level) => ({ id: level.id, lessons: level.lessons.map((id) => ({ id })) })),
    }
    const progress: ProgressState['lessons'] = {}

    order.forEach((id, index) => {
      const states = lessonStates(trail, progress)
      // antes de concluir a lição `index`: ela é a única disponível, e as de depois pedem a vizinha de trás
      expect(states[id], id).toEqual({ state: 'available', step: 0, requires: null })
      order.slice(0, index).forEach((done) => {
        expect(states[done]?.state, done).toBe('done')
      })
      order.slice(index + 1).forEach((locked, offset) => {
        expect(states[locked], locked).toEqual({ state: 'locked', step: 0, requires: order[index + offset] })
      })
      progress[id] = { step: 0, done: true }
    })
    expect(Object.values(lessonStates(trail, progress)).every((item) => item.state === 'done')).toBe(true)
  })

  it('LES-03 todo passo tem revisão: o lance anotado é o esperado e cada afirmação de tática vale no tabuleiro', () => {
    const read = readLessonReviews(join(DATA_DIR, 'lessons'))
    expect(read.violations).toEqual([])
    expect(Object.keys(read.reviews).sort()).toEqual(lessons.map((item) => item.id).sort())
    expect(validateLessonReviews(lessons, read.reviews)).toEqual([])
  })

  it('LES-03 as lições estão marcadas como revisão automática, sem enxadrista (DA-15)', () => {
    const { reviews } = readLessonReviews(join(DATA_DIR, 'lessons'))
    for (const [id, review] of Object.entries(reviews)) expect(review.reviewedBy, id).toBe(AUTO_REVIEW)
  })
})

describe('validateLessonGoals: as metas da v1', () => {
  it('LES-01 aceita três níveis com 30 lições, 8 ou mais por nível', () => {
    const { trail, lessons } = trailOf([10, 10, 10])
    expect(validateLessonGoals(trail, lessons)).toEqual([])
    expect(LESSON_GOALS).toEqual({ lessons: 30, perLevel: 8, minSteps: 4 })
  })

  it('LES-01 recusa trilha sem um dos três níveis ou com os níveis fora de ordem', () => {
    const two = trailOf([15, 15])
    expect(goalRules(two.trail, two.lessons)).toEqual(['goal.levels'])
    const { trail, lessons } = trailOf([10, 10, 10])
    const swapped: Trail = { levels: [trail.levels[1], trail.levels[0], trail.levels[2]] as Trail['levels'] }
    expect(goalRules(swapped, lessons)).toEqual(['goal.levels'])
  })

  it('LES-01 recusa menos de 30 lições e nível com menos de 8', () => {
    const short = trailOf([10, 10, 9])
    expect(goalRules(short.trail, short.lessons)).toEqual(['goal.lesson_count'])
    const lopsided = trailOf([16, 7, 8])
    expect(goalRules(lopsided.trail, lopsided.lessons)).toEqual(['goal.level_size'])
  })

  it('LES-01 recusa duas lições com o mesmo título, lição com menos de 4 passos e minutos que não combinam', () => {
    const { trail, lessons } = trailOf([10, 10, 10])
    const change = (at: number, overrides: Partial<Lesson>) =>
      lessons.map((item, index) => (index === at ? { ...item, ...overrides } : item))

    expect(goalRules(trail, change(3, { title: 'LIÇÃO INICIANTE-1' }))).toEqual(['goal.title_twice'])
    expect(goalRules(trail, change(3, { steps: [STEP, STEP, STEP] }))).toEqual(['goal.step_count'])
    expect(goalRules(trail, change(3, { minutes: 1 }))).toEqual(['goal.minutes'])
    expect(goalRules(trail, change(3, { minutes: 9 }))).toEqual(['goal.minutes'])
    expect(goalRules(trail, change(3, { minutes: 2 }))).toEqual([])
    expect(goalRules(trail, change(3, { minutes: 8 }))).toEqual([])
  })

  it('LES-02 recusa instrução que não abre com uma frase curta, que dá nome ao passo', () => {
    const { trail, lessons } = trailOf([10, 10, 10])
    const withInstruction = (instruction: string) =>
      lessons.map((item, index) =>
        index === 0 ? { ...item, steps: [{ ...STEP, instruction }, STEP, STEP, STEP] } : item,
      )

    expect(goalRules(trail, withInstruction('Salte em L. Leve o cavalo de g1 para f3.'))).toEqual([])
    expect(
      goalRules(trail, withInstruction(`${'O peão anda sempre para a frente e '.repeat(2)}nunca volta. Avance.`)),
    ).toEqual(['goal.step_title'])
    // uma frase só não deixa nada para dizer depois do título
    expect(goalRules(trail, withInstruction('Leve o peão para e4.'))).toEqual(['goal.step_title'])
  })
})

describe('validateLessonReviews: o lance anotado', () => {
  it('LES-03 aceita o lance esperado anotado em PT-BR, com xeque, captura e mate', () => {
    expect(reviewRules({ fen: FORK, expected: 'd5c7', review: { moves: ['Cc7+'] } })).toEqual([])
    expect(reviewRules({ fen: PAWN_TAKES, expected: 'e4d5', review: { moves: ['exd5'] } })).toEqual([])
    expect(reviewRules({ fen: CORRIDOR, expected: 'a1a8', review: { moves: ['Ta8#'] } })).toEqual([])
  })

  it('LES-03 recusa passo marcado como mate que não é mate, xeque que não é xeque e captura que não captura', () => {
    expect(reviewRules({ fen: FORK, expected: 'd5c7', review: { moves: ['Cc7#'] } })).toEqual(['review.moves'])
    expect(reviewRules({ fen: FORK, expected: 'd5c7', review: { moves: ['Cc7'] } })).toEqual(['review.moves'])
    expect(reviewRules({ fen: CORRIDOR, expected: 'a1a8', review: { moves: ['Ta8+'] } })).toEqual(['review.moves'])
    expect(reviewRules({ fen: PAWN_TAKES, expected: 'e4d5', review: { moves: ['d5'] } })).toEqual(['review.moves'])
    expect(reviewRules({ fen: PAWN_TAKES, expected: 'e4e5', review: { moves: ['exd5'] } })).toEqual(['review.moves'])
  })

  it('LES-03 recusa revisão que falta, que sobra ou que não tem um registro por passo e por lance', () => {
    const item = lesson('x')
    const step = { moves: ['e4'] }
    const whole: LessonReview = { reviewedBy: AUTO_REVIEW, steps: [step, step, step, step] }
    const rules = (reviews: Record<string, LessonReview>) =>
      validateLessonReviews([item], reviews).map((violation) => violation.rule)

    expect(rules({ x: whole })).toEqual([])
    expect(rules({})).toEqual(['review.missing'])
    expect(rules({ x: whole, y: whole })).toEqual(['review.orphan'])
    expect(rules({ x: { ...whole, steps: [step, step] } })).toEqual(['review.step_count'])
    expect(rules({ x: { ...whole, steps: [{ moves: ['e4', 'e3'] }, step, step, step] } })).toEqual(['review.moves'])
  })

  it('LES-03 se a posição tem mate em 1, todo lance que dá mate tem de ser esperado', () => {
    const fen = '6k1/4Q3/6K1/8/8/8/8/8 w - - 0 1'
    expect(reviewRules({ fen, expected: 'e7g7', review: { moves: ['Dg7#'] } })).toEqual(['review.other_mate'])
    expect(
      reviewRules({ fen, expected: ['e7g7', 'e7e8', 'e7d8'], review: { moves: ['Dg7#', 'De8#', 'Dd8#'] } }),
    ).toEqual([])
    // também quando o lance esperado nem é o mate
    expect(reviewRules({ fen: CORRIDOR, expected: 'a1a7', review: { moves: ['Ta7'] } })).toEqual(['review.other_mate'])
  })

  it('LES-03 en passant e afogamento são declarados quando acontecem, e só então', () => {
    const passing = '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2'
    expect(reviewRules({ fen: passing, expected: 'e5d6', review: { moves: ['exd6'], enPassant: true } })).toEqual([])
    expect(reviewRules({ fen: passing, expected: 'e5d6', review: { moves: ['exd6'] } })).toEqual(['review.en_passant'])
    expect(reviewRules({ fen: PAWN_TAKES, expected: 'e4d5', review: { moves: ['exd5'], enPassant: true } })).toEqual([
      'review.en_passant',
    ])

    const corner = 'k7/8/1K6/8/8/8/7Q/8 w - - 0 1'
    // longe do rei branco não há mate: Db6 tira todas as casas do rei preto sem dar xeque
    const far = 'k7/8/8/8/3K4/8/8/1Q6 w - - 0 1'
    expect(reviewRules({ fen: far, expected: 'b1b6', review: { moves: ['Db6'], stalemate: true } })).toEqual([])
    expect(reviewRules({ fen: far, expected: 'b1b6', review: { moves: ['Db6'] } })).toEqual(['review.stalemate'])
    expect(reviewRules({ fen: corner, expected: 'h2h8', review: { moves: ['Dh8#'], stalemate: true } })).toEqual([
      'review.stalemate',
    ])
    expect(
      reviewRules({ fen: corner, expected: 'h2h8', review: { moves: ['Dh8#'], wouldStalemate: ['Dc7'] } }),
    ).toEqual([])
    expect(
      reviewRules({ fen: corner, expected: 'h2h8', review: { moves: ['Dh8#'], wouldStalemate: ['Dg2'] } }),
    ).toEqual(['review.would_stalemate'])
  })

  it('LES-03 um passo que continua o anterior tem de sair dele com o lance esperado e uma resposta legal', () => {
    const first = { fen: FORK, expected: 'd5c7', review: { moves: ['Cc7+'] } }
    const second = (fen: string) => ({ fen, expected: 'c7a8', review: { moves: ['Cxa8'], follows: true as const } })
    expect(reviewRules(first, second('r7/2Nk4/8/8/8/8/5PPP/6K1 w - - 0 1'))).toEqual([])
    // o rei preto não chega a d6 num lance
    expect(reviewRules(first, second('r7/2N5/3k4/8/8/8/5PPP/6K1 w - - 0 1'))).toEqual(['review.follows'])
    // o primeiro passo não continua ninguém
    expect(reviewRules(second('r7/2Nk4/8/8/8/8/5PPP/6K1 w - - 0 1'))).toEqual(['review.follows'])
  })
})

describe('validateLessonReviews: as afirmações de tática', () => {
  it('LES-03 garfo: a peça movida ataca todas as peças citadas', () => {
    expect(reviewRules({ fen: FORK, expected: 'd5c7', review: { moves: ['Cc7+'], fork: ['e8', 'a8'] } })).toEqual([])
    expect(reviewRules({ fen: FORK, expected: 'd5c7', review: { moves: ['Cc7+'], fork: ['e8', 'h8'] } })).toEqual([
      'review.fork',
    ])
    // d5 fica vazia: não há peça adversária ali para atacar
    expect(reviewRules({ fen: FORK, expected: 'd5c7', review: { moves: ['Cc7+'], fork: ['e8', 'd5'] } })).toEqual([
      'review.fork',
    ])
  })

  it('LES-03 cravada e espeto: as duas peças estão na linha da peça movida, na ordem de valor que o nome pede', () => {
    const pin = '4k3/8/2n5/8/8/8/8/4KB2 w - - 0 1'
    expect(reviewRules({ fen: pin, expected: 'f1b5', review: { moves: ['Bb5'], pin: ['c6', 'e8'] } })).toEqual([])
    expect(reviewRules({ fen: pin, expected: 'f1b5', review: { moves: ['Bb5'], skewer: ['c6', 'e8'] } })).toEqual([
      'review.skewer',
    ])
    expect(reviewRules({ fen: pin, expected: 'f1c4', review: { moves: ['Bc4'], pin: ['c6', 'e8'] } })).toEqual([
      'review.pin',
    ])

    const skewer = '3q4/8/8/3k4/8/8/8/R3K3 w - - 0 1'
    expect(reviewRules({ fen: skewer, expected: 'a1d1', review: { moves: ['Td1+'], skewer: ['d5', 'd8'] } })).toEqual(
      [],
    )
    expect(reviewRules({ fen: skewer, expected: 'a1d1', review: { moves: ['Td1+'], pin: ['d5', 'd8'] } })).toEqual([
      'review.pin',
    ])
  })

  it('LES-03 ataque descoberto e xeque duplo', () => {
    const knight = '4k3/8/8/8/8/4N3/8/4RK2 w - - 0 1'
    expect(
      reviewRules({ fen: knight, expected: 'e3d5', review: { moves: ['Cd5+'], discovered: ['e1', 'e8'] } }),
    ).toEqual([])
    expect(
      reviewRules({ fen: knight, expected: 'e3d5', review: { moves: ['Cd5+'], discovered: ['e1', 'a8'] } }),
    ).toEqual(['review.discovered'])
    expect(reviewRules({ fen: knight, expected: 'e3d5', review: { moves: ['Cd5+'], doubleCheck: true } })).toEqual([
      'review.double_check',
    ])

    const bishop = '4k3/8/8/8/4B3/8/8/4RK2 w - - 0 1'
    expect(
      reviewRules({
        fen: bishop,
        expected: 'e4c6',
        review: { moves: ['Bc6+'], doubleCheck: true, discovered: ['e1', 'e8'] },
      }),
    ).toEqual([])
  })

  it('LES-03 atacar e defender: a peça movida alcança as casas citadas', () => {
    const knight = '4k3/8/8/4p3/8/8/8/4K1N1 w - - 0 1'
    expect(reviewRules({ fen: knight, expected: 'g1f3', review: { moves: ['Cf3'], attacks: ['e5'] } })).toEqual([])
    expect(reviewRules({ fen: knight, expected: 'g1h3', review: { moves: ['Ch3'], attacks: ['e5'] } })).toEqual([
      'review.attacks',
    ])

    const king = '8/8/8/4k3/4P3/8/4K3/8 w - - 0 1'
    expect(reviewRules({ fen: king, expected: 'e2e3', review: { moves: ['Re3'], defends: ['e4'] } })).toEqual([])
    expect(reviewRules({ fen: king, expected: 'e2e1', review: { moves: ['Re1'], defends: ['e4'] } })).toEqual([
      'review.defends',
    ])
  })

  it('LES-03 sacrifício: a peça pode ser capturada e vale mais do que levou', () => {
    const gift = '6k1/5ppp/8/8/8/3B4/8/6K1 w - - 0 1'
    expect(reviewRules({ fen: gift, expected: 'd3h7', review: { moves: ['Bxh7+'], sacrifice: true } })).toEqual([])
    // capturar uma torre solta não é sacrifício
    const free = 'r5k1/5ppp/8/8/8/5B2/5PPP/6K1 w - - 0 1'
    expect(reviewRules({ fen: free, expected: 'f3a8', review: { moves: ['Bxa8'], sacrifice: true } })).toEqual([
      'review.sacrifice',
    ])
  })

  it('LES-03 remoção do defensor: o lance captura a peça que defendia a casa', () => {
    const fen = '6k1/5ppp/5n2/6B1/8/8/8/6K1 w - - 0 1'
    expect(reviewRules({ fen, expected: 'g5f6', review: { moves: ['Bxf6'], removesDefender: ['f6', 'h7'] } })).toEqual(
      [],
    )
    expect(reviewRules({ fen, expected: 'g5f6', review: { moves: ['Bxf6'], removesDefender: ['f6', 'a1'] } })).toEqual([
      'review.removes_defender',
    ])
    expect(reviewRules({ fen, expected: 'g5h6', review: { moves: ['Bh6'], removesDefender: ['f6', 'h7'] } })).toEqual([
      'review.removes_defender',
    ])
  })

  it('LES-03 oposição e peão passado', () => {
    const kings = '8/8/8/8/8/3kp3/8/4K3 w - - 0 1'
    expect(reviewRules({ fen: kings, expected: 'e1d1', review: { moves: ['Rd1'], opposition: true } })).toEqual([])
    expect(reviewRules({ fen: kings, expected: 'e1f1', review: { moves: ['Rf1'], opposition: true } })).toEqual([
      'review.opposition',
    ])

    expect(reviewRules({ fen: PAWN_TAKES, expected: 'e4d5', review: { moves: ['exd5'], passed: 'd5' } })).toEqual([])
    const guarded = '7k/4p3/8/3p4/4P3/3K4/8/8 w - - 0 1'
    expect(reviewRules({ fen: guarded, expected: 'e4d5', review: { moves: ['exd5'], passed: 'd5' } })).toEqual([
      'review.passed',
    ])
  })

  it('LES-03 mate no lance seguinte: nenhuma resposta escapa', () => {
    const fen = '7k/4Q3/8/5K2/8/8/8/8 w - - 0 1'
    expect(reviewRules({ fen, expected: 'f5g6', review: { moves: ['Rg6'], mateNext: true } })).toEqual([])
    expect(reviewRules({ fen, expected: 'f5f4', review: { moves: ['Rf4'], mateNext: true } })).toEqual([
      'review.mate_next',
    ])
  })

  it('LES-02 o texto do passo só cita peça que está na casa, antes ou depois do lance', () => {
    const step = { fen: FORK, expected: 'd5c7', review: { moves: ['Cc7+'] } }
    expect(reviewRules({ ...step, hint: 'O cavalo de d5 ataca o rei em e8 e a torre preta em a8.' })).toEqual([])
    expect(reviewRules({ ...step, success: 'O cavalo em c7 deu o garfo.' })).toEqual([])
    expect(reviewRules({ ...step, hint: 'Olhe a torre em b8.' })).toEqual(['review.text_piece'])
    expect(reviewRules({ ...step, instruction: 'O garfo. Ataque a torre branca em a8.' })).toEqual([
      'review.text_piece',
    ])
    expect(reviewRules({ ...step, hint: 'O bispo de d5 salta.' })).toEqual(['review.text_piece'])
  })
})

describe('readLessonReviews', () => {
  function folder(files: Record<string, unknown>): string {
    const dir = mkdtempSync(join(tmpdir(), 'pawnly-review-'))
    mkdirSync(join(dir, 'review'))
    for (const [name, value] of Object.entries(files)) {
      writeFileSync(join(dir, 'review', name), typeof value === 'string' ? value : JSON.stringify(value))
    }
    return dir
  }

  it('LES-03 lê a revisão de cada lição pelo nome do arquivo', () => {
    const review = { reviewedBy: AUTO_REVIEW, steps: [{ moves: ['e4'] }] }
    const read = readLessonReviews(folder({ 'o-peao.json': review }))
    expect(read.violations).toEqual([])
    expect(read.reviews).toEqual({ 'o-peao': review })
  })

  it('LES-03 arquivo que não é JSON ou que foge do formato vira violação, e pasta sem revisão volta vazia', () => {
    const read = readLessonReviews(
      folder({
        'a.json': '{ não é json',
        'b.json': { reviewedBy: AUTO_REVIEW, steps: [{ moves: ['e4'], garfo: true }] },
      }),
    )
    expect(read.reviews).toEqual({})
    expect(read.violations.map((violation) => [violation.where.split(':')[0], violation.rule])).toEqual([
      ['lessons/review/a.json', 'file.unreadable'],
      ['lessons/review/b.json', 'schema'],
    ])
    expect(readLessonReviews(mkdtempSync(join(tmpdir(), 'pawnly-review-')))).toEqual({ reviews: {}, violations: [] })
  })
})
