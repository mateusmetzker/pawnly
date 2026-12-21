import type { Roadmap, RoadmapProgress } from '@pawnly/core'
import { t } from '../../lib/i18n'

export function phaseLine(roadmap: Roadmap, progress: RoadmapProgress): string {
  return t('roadmap.phase', {
    n: progress.current + 1,
    total: roadmap.phases.length,
    title: roadmap.phases[progress.current]?.title ?? '',
  })
}

export function rangeLine({ from, to }: { from: number; to: number | null }): string {
  if (to === null) return t('roadmap.range.last', { from })
  if (from === 0) return t('roadmap.range.first', { to: to - 1 })
  return t('roadmap.range.middle', { from, to: to - 1 })
}
