import './clube.css'
import { PIP_STAGES, pipStage } from '@pawnly/core'
import { useState } from 'react'
import { t, tn } from '../../lib/i18n'
import { useSnapshot, useTrail } from '../../lib/store'
import { Card, IconSquare, LoadState, PageHeader, useShowPip } from '../../ui'
import { Character, type CharacterPiece, STAGE_BEHIND, STAGE_FRONT } from '../../ui/Pip/characters'
import { characterOf } from './character'

const CAST: CharacterPiece[] = ['p', 'n', 'b', 'r', 'q', 'k']

/** O Pip vestido como numa fase, para o provador. */
export function Dressed({ stage }: { stage: number }) {
  if (!useShowPip()) return null
  return (
    <svg className="pip provador-pip" viewBox="0 -24 120 156" aria-hidden="true" focusable="false">
      {STAGE_BEHIND[stage]}
      <Character piece="p" />
      {STAGE_FRONT[stage]}
    </svg>
  )
}

/** O caderno do clube (CLB-10): uma figurinha por lição concluída, os colegas e as fases do Pip (CLB-07). */
export function Caderno() {
  const trail = useTrail()
  const snapshot = useSnapshot()
  const current = pipStage(snapshot.lessons.done)
  const [shown, setShown] = useState<number | null>(null)
  if (!trail.data) return <LoadState state={trail.state} onRetry={trail.retry} />

  const stage = shown ?? current
  const lessons = trail.data.levels.flatMap((level) => level.lessons)
  const stageId = (PIP_STAGES[stage] ?? PIP_STAGES[0]).id

  return (
    <>
      <PageHeader
        title={t('clube.album.title')}
        subtitle={t('clube.album.count', { done: snapshot.lessons.done, total: snapshot.lessons.total })}
        lead={<IconSquare icon="book" />}
      />
      <Card>
        <ol className="album">
          {lessons.map((lesson, index) => {
            const done = snapshot.lessons.items[lesson.id]?.state === 'done'
            return (
              <li key={lesson.id} className={done ? 'tem' : undefined}>
                {done ? <Character piece={characterOf(lesson.icon, index)} /> : <span>{index + 1}</span>}
                <span className="sr">
                  {t(done ? 'clube.album.got' : 'clube.album.missing', { title: lesson.title })}
                </span>
              </li>
            )
          })}
        </ol>
      </Card>
      <Card className="provador">
        <h2>{t('clube.stages.title')}</h2>
        <Dressed stage={stage} />
        <b>{t(`clube.stages.name.${stageId}`)}</b>
        <small>
          {stage <= current
            ? t('clube.stages.have')
            : tn('clube.stages.need', (PIP_STAGES[stage]?.lessons ?? 0) - snapshot.lessons.done)}
        </small>
        <div className="seg2">
          {PIP_STAGES.map((item, index) => (
            <button type="button" key={item.id} aria-pressed={index === stage} onClick={() => setShown(index)}>
              {t(`clube.stages.name.${item.id}`)}
            </button>
          ))}
        </div>
      </Card>
      <Card>
        <h2>{t('clube.cast.title')}</h2>
        <ul className="colegas">
          {CAST.map((piece) => (
            <li key={piece}>
              <Character piece={piece} />
              <span>
                <b>{t(`clube.cast.${piece}.name`)}</b>
                <small>{t(`clube.cast.${piece}.line`)}</small>
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  )
}
