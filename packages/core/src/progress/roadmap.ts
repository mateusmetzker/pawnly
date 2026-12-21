import type { Roadmap, RoadmapGoal } from '../contract/content'
import type { Snapshot } from '../contract/snapshot'

export interface GoalProgress {
  id: string
  done: boolean
  /** Quanto a pessoa já tem, nas metas que o app mede. */
  current: number | null
  target: number | null
}

export interface RoadmapProgress {
  /** O índice da fase em que a pessoa está. */
  current: number
  phases: { id: string; done: number; total: number; goals: GoalProgress[] }[]
}

function measure(goal: RoadmapGoal, snapshot: Snapshot): number | null {
  switch (goal.metric) {
    case 'lessons':
      return snapshot.lessons.done
    case 'puzzles':
      return snapshot.puzzles.solved
    case 'puzzleRating':
      return snapshot.puzzles.rating
    case 'openings':
      return snapshot.openings.seen
    case 'gameWins':
      return snapshot.games.wins
    default:
      return null
  }
}

/**
 * Onde a pessoa está no roteiro (RGM-04, RGM-05). Com rating declarado, a fase é a da faixa dele;
 * sem rating, a primeira com meta aberta. O rating de quebra-cabeças não escolhe a fase.
 * O app Flutter repete esta regra; os casos de `roadmap-cases.json` provam as duas.
 */
export function roadmapProgress(roadmap: Roadmap, snapshot: Snapshot): RoadmapProgress {
  const marked = new Set(snapshot.roadmap.goals)
  const phases = roadmap.phases.map((phase) => {
    const goals = phase.goals.map((goal): GoalProgress => {
      const value = measure(goal, snapshot)
      const target = goal.target ?? null
      const done = value === null || target === null ? marked.has(goal.id) : value >= target
      return { id: goal.id, done, current: value === null ? null : value, target }
    })
    return { id: phase.id, done: goals.filter((goal) => goal.done).length, total: goals.length, goals }
  })
  const { rating } = snapshot.roadmap
  const byRating =
    rating === null
      ? -1
      : roadmap.phases.findIndex((phase) => rating >= phase.from && (phase.to === null || rating < phase.to))
  const open = phases.findIndex((phase) => phase.done < phase.total)
  return { current: byRating >= 0 ? byRating : open >= 0 ? open : phases.length - 1, phases }
}
