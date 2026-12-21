import {
  LESSON_LIMITS,
  type Lesson,
  PIP_SENTENCE_MAX,
  positionFromFen,
  STEP_TITLE_MAX,
  stepTitle,
  TRAIL_LEVEL_IDS,
  type Trail,
  toneProblem,
  tryUci,
} from '@pawnly/core'
import type { Violation } from '../types'

/**
 * Regras das lições (design, "Regras de conteúdo"). Devolve a lista de
 * violações; lista vazia quer dizer conteúdo válido.
 *
 * - 3 a 8 passos; todo passo é um lance (DA-16);
 * - todo FEN é completo e legal, com os dois reis (N1);
 * - todo `expected` é legal no `fen` do passo;
 * - `hint` até 140 (LES-04), `success` até 100 (MAS-03), `instruction` até 240;
 * - frases sem culpa, ameaça ou urgência (MAS-04);
 * - ids únicos; toda lição está em um nível só; trilha e lições batem.
 *
 * Estas regras valem para qualquer conteúdo, inclusive o fixo dos testes de
 * tela. As metas da v1 ficam em `validateLessonGoals`.
 */
export function validateLessons(trail: Trail, lessons: readonly Lesson[]): Violation[] {
  const violations: Violation[] = []
  const add = (where: string, rule: string, message: string) => violations.push({ where, rule, message })

  const ids = new Set<string>()
  for (const lesson of lessons) {
    if (ids.has(lesson.id)) add(lesson.id, 'lesson.duplicate_id', 'id repetido entre as lições')
    ids.add(lesson.id)
  }

  const placed = new Map<string, string>()
  for (const level of trail.levels) {
    for (const id of level.lessons) {
      const other = placed.get(id)
      if (other !== undefined) add(id, 'trail.lesson_twice', `a lição está em "${other}" e em "${level.id}"`)
      placed.set(id, level.id)
      if (!ids.has(id)) add(id, 'trail.lesson_missing', `a trilha cita a lição, mas não há arquivo dela`)
    }
  }
  const levelIds = trail.levels.map((level) => level.id)
  if (new Set(levelIds).size !== levelIds.length) add('trail', 'trail.duplicate_level', 'nível repetido na trilha')

  for (const lesson of lessons) {
    if (!placed.has(lesson.id)) add(lesson.id, 'lesson.not_in_trail', 'a lição não está em nenhum nível da trilha')
    const count = lesson.steps.length
    if (count < LESSON_LIMITS.minSteps || count > LESSON_LIMITS.maxSteps) {
      add(
        lesson.id,
        'lesson.step_count',
        `${count} passos; o certo é de ${LESSON_LIMITS.minSteps} a ${LESSON_LIMITS.maxSteps}`,
      )
    }
    lesson.steps.forEach((step, index) => {
      const where = `${lesson.id}#${index + 1}`
      if (step.instruction.length > LESSON_LIMITS.instruction) {
        add(
          where,
          'step.instruction_long',
          `instrução com ${step.instruction.length} caracteres (até ${LESSON_LIMITS.instruction})`,
        )
      }
      if (step.hint.length > LESSON_LIMITS.hint) {
        add(where, 'step.hint_long', `dica com ${step.hint.length} caracteres (até ${LESSON_LIMITS.hint})`)
      }
      if (step.success.length > Math.min(LESSON_LIMITS.success, PIP_SENTENCE_MAX)) {
        add(
          where,
          'step.success_long',
          `frase de acerto com ${step.success.length} caracteres (até ${LESSON_LIMITS.success})`,
        )
      }
      for (const [field, text] of [
        ['instruction', step.instruction],
        ['hint', step.hint],
        ['success', step.success],
      ] as const) {
        const problem = toneProblem(text)
        if (problem) add(where, 'step.tone', `${field} tem ${problem}`)
      }

      if (step.fen.trim().split(/\s+/).length !== 6) {
        add(where, 'step.fen_incomplete', 'o FEN precisa das 6 partes')
        return
      }
      const position = positionFromFen(step.fen)
      if (!position.ok) {
        add(where, 'step.fen_invalid', 'o FEN não é uma posição legal com os dois reis')
        return
      }
      if (step.expected.length === 0) add(where, 'step.no_expected', 'o passo não tem lance esperado')
      for (const uci of step.expected) {
        if (!tryUci(position.pos, uci).ok)
          add(where, 'step.expected_illegal', `o lance esperado ${uci} não é legal na posição`)
      }
    })
  }
  return violations
}

/** As metas da trilha na v1 (spec, Goals; design, "Regras de conteúdo"). */
export const LESSON_GOALS = { lessons: 30, perLevel: 8, minSteps: 4 } as const

/**
 * As metas da v1, cobradas do conteúdo de verdade (`data/`), não de qualquer
 * conteúdo: `validateLessons` continua aceitando uma trilha pequena de teste.
 *
 * - os 3 níveis, na ordem Iniciante, Intermediário, Avançado (LES-01);
 * - 30 lições ou mais, 8 ou mais em cada nível;
 * - 4 a 8 passos por lição;
 * - títulos únicos: "Conclua X antes" aponta para uma lição só (LES-06);
 * - minutos que combinam com o número de passos;
 * - toda instrução abre com uma frase curta, que dá nome ao passo.
 */
export function validateLessonGoals(trail: Trail, lessons: readonly Lesson[]): Violation[] {
  const violations: Violation[] = []
  const add = (where: string, rule: string, message: string) => violations.push({ where, rule, message })

  const levelIds = trail.levels.map((level) => level.id)
  if (levelIds.join() !== TRAIL_LEVEL_IDS.join()) {
    add(
      'trail',
      'goal.levels',
      `os níveis são ${TRAIL_LEVEL_IDS.join(', ')}, nesta ordem; a trilha tem ${levelIds.join(', ')}`,
    )
  }
  for (const level of trail.levels) {
    if (level.lessons.length < LESSON_GOALS.perLevel) {
      add(level.id, 'goal.level_size', `${level.lessons.length} lições; a meta é ${LESSON_GOALS.perLevel} ou mais`)
    }
  }
  if (lessons.length < LESSON_GOALS.lessons) {
    add('trail', 'goal.lesson_count', `${lessons.length} lições; a meta é ${LESSON_GOALS.lessons} ou mais`)
  }

  const titles = new Map<string, string>()
  for (const lesson of lessons) {
    const key = lesson.title.trim().toLocaleLowerCase('pt-BR')
    const twin = titles.get(key)
    if (twin !== undefined) add(lesson.id, 'goal.title_twice', `o título "${lesson.title}" também é de "${twin}"`)
    titles.set(key, lesson.id)

    const steps = lesson.steps.length
    if (steps < LESSON_GOALS.minSteps) {
      add(
        lesson.id,
        'goal.step_count',
        `${steps} passos; a meta é de ${LESSON_GOALS.minSteps} a ${LESSON_LIMITS.maxSteps}`,
      )
    }
    if (lesson.minutes < Math.ceil(steps / 2) || lesson.minutes > steps * 2) {
      add(lesson.id, 'goal.minutes', `${lesson.minutes} min não combina com ${steps} passos`)
    }
    lesson.steps.forEach((step, index) => {
      const title = stepTitle(step.instruction)
      if (title.length > STEP_TITLE_MAX || title.length + 1 >= step.instruction.trim().length) {
        add(
          `${lesson.id}#${index + 1}`,
          'goal.step_title',
          `a instrução abre com uma frase de até ${STEP_TITLE_MAX} caracteres e segue com o que fazer; achei "${title}"`,
        )
      }
    })
  }
  return violations
}
