import { roadmapProgress } from '@pawnly/core'
import { t } from '../../lib/i18n'
import { useRoadmap, useSnapshot } from '../../lib/store'
import { ActionRow } from '../../ui'
import { phaseLine } from './phase'

/** A entrada do roteiro no Início (RGM-07), com a fase em que a pessoa está. */
export function RoadmapCard() {
  const { data } = useRoadmap()
  const snapshot = useSnapshot()
  return (
    <ActionRow
      icon="trophy"
      title={t('roadmap.title')}
      subtitle={data ? phaseLine(data, roadmapProgress(data, snapshot)) : t('roadmap.open')}
      to="/app/roadmap"
    />
  )
}
