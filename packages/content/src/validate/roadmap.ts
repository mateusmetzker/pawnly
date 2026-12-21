import type { Roadmap } from '@pawnly/core'
import type { Violation } from '../types'

/** Regras do roteiro: faixas contíguas a partir de 0, a última sem teto, metas únicas. */
export function validateRoadmap(roadmap: Roadmap): Violation[] {
  const violations: Violation[] = []
  const add = (rule: string, message: string) => violations.push({ where: 'roadmap.json', rule, message })
  const ids = new Set<string>()
  let next: number | null = 0
  for (const phase of roadmap.phases) {
    if (phase.from !== next || (phase.to !== null && phase.to <= phase.from)) {
      add('roadmap.range', `a faixa de "${phase.id}" não continua a anterior`)
    }
    next = phase.to
    for (const goal of phase.goals) {
      if (ids.has(goal.id)) add('roadmap.goal_id', `meta repetida: "${goal.id}"`)
      ids.add(goal.id)
      if ((goal.metric === undefined) !== (goal.target === undefined)) {
        add('roadmap.goal_metric', `"${goal.id}" precisa de métrica e alvo juntos`)
      }
    }
  }
  if (next !== null) add('roadmap.range', 'a última fase não tem teto')
  return violations
}
