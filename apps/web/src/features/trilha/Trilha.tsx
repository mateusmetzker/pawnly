import type { Snapshot } from '@pawnly/core'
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

function LessonRow({
  lesson,
  snapshot,
  titles,
}: {
  lesson: TrailLesson
  snapshot: Snapshot
  titles: Map<string, string>
}) {
  const item = snapshot.lessons.items[lesson.id]
  const state = item?.state ?? 'locked'

  if (state === 'locked') {
    const required = item?.requires ? titles.get(item.requires) : undefined
    return (
      <ListRow
        title={lesson.title}
        subtitle={required ? t('trilha.lesson.locked', { title: required }) : undefined}
        icon={iconOf(lesson)}
        state="locked"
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
  const current = placed.find(({ lesson }) => lesson.id === snapshot.lessons.next)?.level ?? trail.levels[0]

  if (placed.length === 0) return <PipEmpty mood="pensando" text={t('trilha.pip.empty')} />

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
                  {t('trilha.levelCount', { done: count?.done ?? 0, total: count?.total ?? level.lessons.length })}
                </span>
              </h2>
              {level.lessons.map((lesson) => (
                <LessonRow key={lesson.id} lesson={lesson} snapshot={snapshot} titles={titles} />
              ))}
            </section>
          )
        })}
    </>
  )
}
