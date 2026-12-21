import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type Lesson, positionFromFen, type Trail, toneProblem, tryUci } from '@pawnly/core'
import { describe, expect, it } from 'vitest'
import { ContentError, loadContent, toOpeningList, toTrailView, validateLessons } from './index'

const STEP = {
  fen: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1',
  instruction: 'Leve o peão de e2 para e4.',
  expected: ['e2e4'],
  hint: 'Duas casas à frente.',
  success: 'Isso!',
}

function lesson(id: string, steps: Lesson['steps'] = [STEP, STEP, STEP]): Lesson {
  return { id, title: `Lição ${id}`, minutes: 3, icon: 'pawn', steps }
}

function trail(...ids: string[]): Trail {
  return { levels: [{ id: 'iniciante', title: 'Iniciante', lessons: ids }] }
}

function rules(trailValue: Trail, lessons: Lesson[]): string[] {
  return validateLessons(trailValue, lessons).map((violation) => violation.rule)
}

/** Escreve uma pasta de conteúdo temporária, para provar que conteúdo inválido não carrega. */
function writeContent(files: Record<string, unknown>): string {
  const dir = mkdtempSync(join(tmpdir(), 'pawnly-content-'))
  mkdirSync(join(dir, 'lessons'))
  for (const [name, value] of Object.entries(files)) {
    writeFileSync(join(dir, name), typeof value === 'string' ? value : JSON.stringify(value))
  }
  return dir
}

describe('o conteúdo real', () => {
  const content = loadContent()

  it('LES-02 carrega a trilha com os níveis e as duas primeiras lições, na ordem', () => {
    expect(content.trail.levels.map((level) => level.id)).toEqual(['iniciante', 'intermediario', 'avancado'])
    expect(content.trail.levels[0]?.lessons.slice(0, 2)).toEqual(['o-peao', 'o-cavalo'])
    expect(Object.keys(content.lessons).slice(0, 2)).toEqual(['o-peao', 'o-cavalo'])
  })

  it('LES-02 toda lição tem título, minutos e, em cada passo, tabuleiro e instrução em texto', () => {
    const lessons = Object.values(content.lessons)
    expect(lessons.length).toBeGreaterThanOrEqual(2)
    for (const item of lessons) {
      expect(item.title.trim(), item.id).not.toBe('')
      expect(item.minutes, item.id).toBeGreaterThan(0)
      expect(item.steps.length, item.id).toBeGreaterThanOrEqual(3)
      expect(item.steps.length, item.id).toBeLessThanOrEqual(8)
      for (const step of item.steps) {
        expect(positionFromFen(step.fen).ok, `${item.id}: ${step.fen}`).toBe(true)
        expect(step.instruction.trim(), item.id).not.toBe('')
      }
    }
  })

  it('LES-03 todo lance esperado de toda lição é legal na posição do passo', () => {
    for (const item of Object.values(content.lessons)) {
      for (const [index, step] of item.steps.entries()) {
        const position = positionFromFen(step.fen)
        if (!position.ok) throw new Error(`${item.id}#${index + 1}: FEN inválido`)
        expect(step.expected.length, `${item.id}#${index + 1}`).toBeGreaterThan(0)
        for (const uci of step.expected) {
          expect(tryUci(position.pos, uci).ok, `${item.id}#${index + 1}: ${uci}`).toBe(true)
        }
      }
    }
  })

  it('LES-04 toda dica tem no máximo 140 caracteres', () => {
    for (const item of Object.values(content.lessons)) {
      for (const step of item.steps) {
        expect(step.hint.length, `${item.id}: ${step.hint}`).toBeLessThanOrEqual(140)
        expect(step.hint.trim(), item.id).not.toBe('')
      }
    }
  })

  it('MAS-03 toda frase de acerto tem no máximo 100 caracteres', () => {
    for (const item of Object.values(content.lessons)) {
      for (const step of item.steps) {
        expect(step.success.length, `${item.id}: ${step.success}`).toBeLessThanOrEqual(100)
        expect(step.success.trim(), item.id).not.toBe('')
      }
    }
  })

  it('MAS-04 nenhuma dica ou frase das lições tem culpa, ameaça ou urgência', () => {
    for (const item of Object.values(content.lessons)) {
      for (const step of item.steps) {
        for (const text of [step.instruction, step.hint, step.success]) {
          expect(toneProblem(text), `${item.id}: ${text}`).toBeNull()
        }
      }
    }
  })

  it('LES-02 a trilha servida traz, de cada lição, título, minutos, ícone e a contagem de passos', () => {
    const view = toTrailView(content)
    const first = view.levels[0]?.lessons[0]
    const source = content.lessons['o-peao']
    expect(first).toEqual({
      id: 'o-peao',
      title: source?.title,
      minutes: source?.minutes,
      icon: source?.icon,
      steps: source?.steps.length,
    })
    expect(view.levels.map((level) => level.lessons.length)).toEqual(
      content.trail.levels.map((level) => level.lessons.length),
    )
    expect(toOpeningList(content).openings).toHaveLength(content.openings.length)
  })
})

describe('validateLessons: as regras de conteúdo', () => {
  it('LES-03 aceita uma lição bem formada', () => {
    expect(validateLessons(trail('a', 'b'), [lesson('a'), lesson('b')])).toEqual([])
  })

  it('PLY-02 recusa passo com lance esperado ilegal', () => {
    const bad = lesson('a', [STEP, { ...STEP, expected: ['e2e5'] }, STEP])
    expect(validateLessons(trail('a'), [bad])).toEqual([
      { where: 'a#2', rule: 'step.expected_illegal', message: expect.stringContaining('e2e5') },
    ])
  })

  it('PLY-02 recusa passo com FEN sem rei, incompleto ou ilegal', () => {
    // o FEN da demonstração do protótipo não tem reis
    expect(rules(trail('a'), [lesson('a', [{ ...STEP, fen: '8/8/8/4p3/8/8/8/6N1 w - - 0 1' }, STEP, STEP])])).toEqual([
      'step.fen_invalid',
    ])
    expect(rules(trail('a'), [lesson('a', [{ ...STEP, fen: '4k3/8/8/8/8/8/4P3/4K3' }, STEP, STEP])])).toEqual([
      'step.fen_incomplete',
    ])
    expect(rules(trail('a'), [lesson('a', [{ ...STEP, fen: '4k3/8/8/8/8/8/8/4RK2 w - - 0 1' }, STEP, STEP])])).toEqual([
      'step.fen_invalid',
    ])
  })

  it('LES-04 recusa dica com mais de 140 caracteres', () => {
    expect(rules(trail('a'), [lesson('a', [{ ...STEP, hint: 'x'.repeat(140) }, STEP, STEP])])).toEqual([])
    expect(rules(trail('a'), [lesson('a', [{ ...STEP, hint: 'x'.repeat(141) }, STEP, STEP])])).toEqual([
      'step.hint_long',
    ])
  })

  it('MAS-03 recusa frase de acerto com mais de 100 caracteres', () => {
    expect(rules(trail('a'), [lesson('a', [{ ...STEP, success: 'x'.repeat(100) }, STEP, STEP])])).toEqual([])
    expect(rules(trail('a'), [lesson('a', [{ ...STEP, success: 'x'.repeat(101) }, STEP, STEP])])).toEqual([
      'step.success_long',
    ])
  })

  it('MAS-04 recusa dica ou frase com culpa, ameaça ou urgência', () => {
    expect(rules(trail('a'), [lesson('a', [{ ...STEP, hint: 'Você errou de novo.' }, STEP, STEP])])).toEqual([
      'step.tone',
    ])
    expect(
      rules(trail('a'), [lesson('a', [{ ...STEP, success: 'Corra, você vai perder a sequência!' }, STEP, STEP])]),
    ).toEqual(['step.tone'])
  })

  it('LES-02 recusa lição com menos de 3 ou mais de 8 passos', () => {
    expect(rules(trail('a'), [lesson('a', [STEP, STEP])])).toEqual(['lesson.step_count'])
    expect(
      rules(trail('a'), [
        lesson(
          'a',
          Array.from({ length: 9 }, () => STEP),
        ),
      ]),
    ).toEqual(['lesson.step_count'])
    expect(
      rules(trail('a'), [
        lesson(
          'a',
          Array.from({ length: 8 }, () => STEP),
        ),
      ]),
    ).toEqual([])
  })

  it('LES-05 recusa lição fora da trilha, citada duas vezes, repetida ou sem arquivo', () => {
    expect(rules(trail('a'), [lesson('a'), lesson('b')])).toEqual(['lesson.not_in_trail'])
    expect(rules(trail('a', 'b'), [lesson('a')])).toEqual(['trail.lesson_missing'])
    expect(rules(trail('a'), [lesson('a'), lesson('a')])).toEqual(['lesson.duplicate_id'])
    const twice: Trail = {
      levels: [
        { id: 'iniciante', title: 'Iniciante', lessons: ['a'] },
        { id: 'intermediario', title: 'Intermediário', lessons: ['a'] },
      ],
    }
    expect(rules(twice, [lesson('a')])).toEqual(['trail.lesson_twice'])
  })
})

describe('loadContent: conteúdo inválido não carrega', () => {
  it('PLY-02 falha com a lista de violações quando uma lição tem lance ilegal', () => {
    const dir = writeContent({
      'trail.json': trail('a'),
      'lessons/a.json': lesson('a', [STEP, { ...STEP, expected: ['e2e5'] }, STEP]),
    })
    let thrown: unknown
    try {
      loadContent(dir)
    } catch (error) {
      thrown = error
    }
    expect(thrown).toBeInstanceOf(ContentError)
    expect((thrown as ContentError).violations.map((violation) => violation.rule)).toEqual(['step.expected_illegal'])
  })

  it('PLY-02 falha quando o arquivo não é JSON, foge do schema ou tem o nome diferente do id', () => {
    const broken = writeContent({ 'trail.json': trail('a'), 'lessons/a.json': '{ não é json' })
    expect(() => loadContent(broken)).toThrow(ContentError)

    const extra = writeContent({ 'trail.json': trail('a'), 'lessons/a.json': { ...lesson('a'), surpresa: true } })
    expect(() => loadContent(extra)).toThrow(/schema/)

    const renamed = writeContent({ 'trail.json': trail('a'), 'lessons/outro.json': lesson('a') })
    expect(() => loadContent(renamed)).toThrow(/lesson\.file_name/)
  })

  it('LES-02 carrega uma pasta válida e entrega as lições na ordem da trilha', () => {
    const dir = writeContent({
      'trail.json': trail('b', 'a'),
      'lessons/a.json': lesson('a'),
      'lessons/b.json': lesson('b'),
    })
    const content = loadContent(dir)
    expect(Object.keys(content.lessons)).toEqual(['b', 'a'])
    expect(content.openings).toEqual([])
    expect(content.puzzles).toEqual([])
  })
})
