import type { TrailView } from '@pawnly/core'

export type TrailLesson = TrailView['levels'][number]['lessons'][number]

export interface PlacedLesson {
  lesson: TrailLesson
  /** A posição da lição na trilha inteira, a partir de 1. */
  number: number
  level: TrailView['levels'][number]
}

/** As lições na ordem da trilha, cada uma com o seu número e o seu nível. */
export function placeLessons(trail: TrailView): PlacedLesson[] {
  const placed: PlacedLesson[] = []
  for (const level of trail.levels) {
    for (const lesson of level.lessons) placed.push({ lesson, number: placed.length + 1, level })
  }
  return placed
}

export function findLesson(trail: TrailView, id: string | null | undefined): PlacedLesson | undefined {
  if (id === null || id === undefined) return undefined
  return placeLessons(trail).find((placed) => placed.lesson.id === id)
}

export function lessonPath(id: string): string {
  return `/app/licao/${encodeURIComponent(id)}`
}
