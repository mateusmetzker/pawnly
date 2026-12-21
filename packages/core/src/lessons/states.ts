import type { ProgressState } from '../contract/progress'
import type { LessonItem } from '../contract/snapshot'

/** A ordem da trilha: níveis e, em cada um, as lições. A resposta de `/v1/content/trail` tem esta forma. */
export interface TrailShape {
  levels: readonly { id: string; lessons: readonly { id: string }[] }[]
}

/**
 * O estado de cada lição, em ordem de trilha (LES-05, LES-06): concluída;
 * disponível, se for a primeira ou se a anterior estiver concluída; ou
 * bloqueada, com `requires` dizendo qual lição vem antes.
 */
export function lessonStates(trail: TrailShape, lessons: ProgressState['lessons']): Record<string, LessonItem> {
  const items: Record<string, LessonItem> = {}
  let previous: string | null = null
  let previousDone = true
  for (const level of trail.levels) {
    for (const { id } of level.lessons) {
      const progress = Object.hasOwn(lessons, id) ? lessons[id] : undefined
      const done = progress?.done === true
      const step = progress?.step ?? 0
      if (done) items[id] = { state: 'done', step, requires: null }
      else if (previousDone) items[id] = { state: 'available', step, requires: null }
      else items[id] = { state: 'locked', step, requires: previous }
      previous = id
      previousDone = done
    }
  }
  return items
}
