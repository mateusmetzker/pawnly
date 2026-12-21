import type { Roadmap } from '@pawnly/core'
import { describe, expect, it } from 'vitest'
import { loadContent } from './load'
import { validateRoadmap } from './validate/roadmap'

const content = loadContent()
const roadmap = content.roadmap as Roadmap
const goals = roadmap.phases.flatMap((phase) => phase.goals)

describe('o roteiro de verdade', () => {
  it('RGM-01 carrega e passa nas regras', () => {
    expect(validateRoadmap(roadmap)).toEqual([])
  })

  it('RGM-02 são 8 fases de 0 até o GM, cada uma com estudo, volume, livros e metas', () => {
    expect(roadmap.phases).toHaveLength(8)
    expect(roadmap.phases[0]?.from).toBe(0)
    expect(roadmap.phases.at(-1)?.to).toBeNull()
    for (const phase of roadmap.phases) {
      expect(phase.study.length, phase.id).toBeGreaterThan(0)
      expect(phase.volume, phase.id).not.toBe('')
      expect(phase.books.length, phase.id).toBeGreaterThan(0)
      expect(phase.outside.length, phase.id).toBeGreaterThan(0)
    }
  })

  it('RGM-03 os critérios de GM trazem rating, partidas, norma, fonte, data e o aviso', () => {
    const text = roadmap.gm.criteria.join(' ')
    for (const needed of ['2500', '27 partidas', '9 partidas', '2600', '2380', '35%', 'no mínimo 3', '1.5.6']) {
      expect(text).toContain(needed)
    }
    expect(roadmap.gm.sources.every((source) => source.url.startsWith('https://handbook.fide.com/'))).toBe(true)
    expect(roadmap.checkedAt).toBe('2026-12-21')
    expect(roadmap.disclaimer).toContain('não garante')
  })

  it('RGM-04 toda meta medida cabe no que o Pawnly tem', () => {
    const limit = {
      lessons: Object.keys(content.lessons).length,
      puzzles: content.puzzles.length,
      puzzleRating: 2000,
      openings: content.openings.reduce((sum, opening) => sum + opening.variations.length, 0),
      gameWins: 1000,
    }
    for (const goal of goals) {
      if (goal.metric) expect(goal.target, goal.id).toBeLessThanOrEqual(limit[goal.metric])
    }
  })

  it('RGM-01 faixa com buraco, meta repetida e métrica sem alvo são recusadas', () => {
    const [first, second, ...rest] = roadmap.phases as [Roadmap['phases'][number], Roadmap['phases'][number]]
    const bad = {
      ...roadmap,
      phases: [
        first,
        { ...second, from: 900, goals: [first.goals[0] as never, { id: 'x', text: 'x', target: 1 }] },
        ...rest,
      ],
    }
    expect(validateRoadmap(bad).map((violation) => violation.rule)).toEqual([
      'roadmap.range',
      'roadmap.goal_id',
      'roadmap.goal_metric',
    ])
  })
})
