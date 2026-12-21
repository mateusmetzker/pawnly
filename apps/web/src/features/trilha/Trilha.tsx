import './trilha.css'
import { lockedLevels, lockInfo, type Snapshot } from '@pawnly/core'
import { useState } from 'react'
import { t, tn } from '../../lib/i18n'
import { useSnapshot, useTrail } from '../../lib/store'
import {
  Card,
  Icon,
  type IconName,
  isIconName,
  ListRow,
  type ListRowState,
  LoadState,
  Mark,
  PageHeader,
  Pill,
  PipEmpty,
  ProgressBar,
} from '../../ui'
import { lessonPath, placeLessons, type TrailLesson } from './trail'

function iconOf(lesson: TrailLesson): IconName {
  return isIconName(lesson.icon) ? lesson.icon : 'board'
}

interface LessonRowProps {
  lesson: TrailLesson
  snapshot: Snapshot
  titles: Map<string, string>
  /** A pessoa já tocou nesta lição bloqueada: a linha diz qual lição vem antes. */
  explained: boolean
  onLockedTap: (lesson: TrailLesson, required: string) => void
}

function LessonRow({ lesson, snapshot, titles, explained, onLockedTap }: LessonRowProps) {
  const item = snapshot.lessons.items[lesson.id]
  const state = item?.state ?? 'locked'

  if (state === 'locked') {
    const lock = lockInfo(snapshot.lessons, lesson.id)
    const required = lock ? titles.get(lock.requires) : undefined
    // A lição logo depois da atual já mostra o que falta; as outras mostram quando a pessoa toca (LES-06).
    const names = required !== undefined && (lock?.direct === true || explained)
    return (
      <ListRow
        title={lesson.title}
        subtitle={
          names
            ? t('trilha.lesson.locked', { title: required, minutes: lesson.minutes })
            : t('trilha.lesson.lockedFar', { minutes: lesson.minutes })
        }
        subtitleIcon={names ? undefined : 'clock'}
        icon={iconOf(lesson)}
        state="locked"
        onClick={required !== undefined ? () => onLockedTap(lesson, required) : undefined}
      />
    )
  }

  const step = item?.step ?? 0
  const inProgress = state === 'available' && step > 0
  const rowState: ListRowState = state === 'done' ? 'done' : snapshot.lessons.next === lesson.id ? 'current' : 'default'
  const subtitle =
    state === 'done'
      ? t('trilha.lesson.done', { minutes: lesson.minutes })
      : inProgress
        ? t('trilha.lesson.inProgress', {
            minutes: lesson.minutes,
            step: Math.min(step + 1, lesson.steps),
            total: lesson.steps,
          })
        : t('trilha.lesson.available', { minutes: lesson.minutes })
  return (
    <ListRow
      title={lesson.title}
      subtitle={subtitle}
      subtitleIcon="clock"
      icon={iconOf(lesson)}
      state={rowState}
      to={lessonPath(lesson.id)}
    />
  )
}

/** A trilha de lições: os níveis e, em cada um, as lições com título, minutos e estado. */
export function Trilha() {
  const trail = useTrail()
  const snapshot = useSnapshot()

  return (
    <LoadState state={trail.state} onRetry={trail.retry}>
      {trail.data ? <TrailBody trail={trail.data} snapshot={snapshot} /> : null}
    </LoadState>
  )
}

function TrailBody({
  trail,
  snapshot,
}: {
  trail: NonNullable<ReturnType<typeof useTrail>['data']>
  snapshot: Snapshot
}) {
  const placed = placeLessons(trail)
  const titles = new Map(placed.map(({ lesson }) => [lesson.id, lesson.title]))
  const { done, total } = snapshot.lessons
  // O nível da lição a fazer agora; com a trilha toda concluída, o último.
  const current =
    placed.find(({ lesson }) => lesson.id === snapshot.lessons.next)?.level ?? placed[placed.length - 1]?.level
  const locked = lockedLevels(trail, snapshot.lessons)
  // As lições bloqueadas em que a pessoa tocou, e a frase da última, para o leitor de tela.
  const [explained, setExplained] = useState<readonly string[]>([])
  const [said, setSaid] = useState('')

  if (placed.length === 0) return <PipEmpty mood="pensando" text={t('trilha.pip.empty')} />

  const onLockedTap = (lesson: TrailLesson, required: string) => {
    setExplained((ids) => (ids.includes(lesson.id) ? ids : [...ids, lesson.id]))
    setSaid(t('trilha.lesson.lockedSay', { lesson: lesson.title, title: required }))
  }

  return (
    <>
      <PageHeader
        title={t('trilha.title')}
        subtitle={tn('trilha.count', total, { done })}
        lead={
          <span className="amk">
            <Mark />
          </span>
        }
        trailing={
          current ? (
            <Pill volt icon="cap">
              {current.title}
            </Pill>
          ) : undefined
        }
      />
      <Card>
        <div className="row sp">
          <b>{t('trilha.progress')}</b>
          <span className="mut">{total > 0 ? Math.round((done * 100) / total) : 0}%</span>
        </div>
        <ProgressBar className="trail-bar" value={done} max={Math.max(total, 1)} label={t('trilha.progress')} />
      </Card>
      {trail.levels
        .filter((level) => level.lessons.length > 0)
        .map((level) => {
          const count = snapshot.lessons.levels.find((item) => item.id === level.id)
          return (
            <section key={level.id} className="trail-level" aria-labelledby={`nivel-${level.id}`}>
              <h2 className="lvlh" id={`nivel-${level.id}`}>
                <span>
                  <Icon name="level" />
                  {level.title}
                </span>
                <span className="mut">
                  {locked.includes(level.id)
                    ? t('trilha.levelLocked')
                    : t('trilha.levelCount', { done: count?.done ?? 0, total: count?.total ?? level.lessons.length })}
                </span>
              </h2>
              <div className="les2">
                {level.lessons.map((lesson) => (
                  <LessonRow
                    key={lesson.id}
                    lesson={lesson}
                    snapshot={snapshot}
                    titles={titles}
                    explained={explained.includes(lesson.id)}
                    onLockedTap={onLockedTap}
                  />
                ))}
              </div>
            </section>
          )
        })}
      <p className="sr" role="status">
        {said}
      </p>
    </>
  )
}
