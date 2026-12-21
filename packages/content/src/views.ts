import type { OpeningList, TrailView } from '@pawnly/core'
import type { Content } from './types'

/** A trilha como `/v1/content/trail` responde: cada lição com título, minutos, ícone e a contagem de passos. */
export function toTrailView(content: Content): TrailView {
  return {
    levels: content.trail.levels.map((level) => ({
      id: level.id,
      title: level.title,
      lessons: level.lessons.flatMap((id) => {
        const lesson = content.lessons[id]
        if (!lesson) return []
        return [{ id, title: lesson.title, minutes: lesson.minutes, icon: lesson.icon, steps: lesson.steps.length }]
      }),
    })),
  }
}

/** As aberturas como `/v1/content/openings` responde, na ordem do conteúdo. */
export function toOpeningList(content: Content): OpeningList {
  return {
    openings: content.openings.map((opening) => ({
      id: opening.id,
      name: opening.name,
      color: opening.color,
      level: opening.level,
      variations: opening.variations.map((variation) => ({ id: variation.id, name: variation.name })),
    })),
  }
}
