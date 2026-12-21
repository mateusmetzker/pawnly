import './trilha.css'
import { t } from '../../lib/i18n'
import { useLesson, useSnapshot, useTrail } from '../../lib/store'
import { ActionRow, Card, Icon, isIconName, LoadState, ProgressBar, UiLink } from '../../ui'
import { MiniBoard } from '../../ui/MiniBoard'
import { findLesson, lessonPath } from './trail'

/** O cartão principal da tela inicial: continuar (ou começar) a próxima lição da trilha. */
export function ContinueLessonCard() {
  const trail = useTrail()
  const snapshot = useSnapshot()
  if (!trail.data) return <LoadState state={trail.state} onRetry={trail.retry} />

  const next = findLesson(trail.data, snapshot.lessons.next)
  if (!next) {
    if (snapshot.lessons.total === 0) return null
    return (
      <ActionRow
        primary
        icon="trophy"
        title={t('trilha.home.allDone')}
        subtitle={t('trilha.home.allDoneDetail')}
        to="/app/trilha"
      />
    )
  }

  const { lesson, number } = next
  const step = snapshot.lessons.items[lesson.id]?.step ?? 0
  const title = t(step > 0 ? 'trilha.home.continue' : 'trilha.home.start', { number })
  const detail =
    step > 0
      ? t('trilha.home.detailInProgress', {
          title: lesson.title,
          step: Math.min(step + 1, lesson.steps),
          total: lesson.steps,
          minutes: lesson.minutes,
        })
      : t('trilha.home.detail', { title: lesson.title, minutes: lesson.minutes })
  return <FocusCard id={lesson.id} step={step} title={title} detail={detail} icon={lesson.icon} />
}

/** O foco do Início (CLB-03): o tabuleiro da lição e uma ação, num link só. */
function FocusCard(props: { id: string; step: number; title: string; detail: string; icon: string }) {
  const lesson = useLesson(props.id)
  const fen = (lesson.data?.steps[props.step] ?? lesson.data?.steps[0])?.fen
  return (
    <UiLink className="foco" to={lessonPath(props.id)}>
      <span className="foco-tit">
        <Icon name={isIconName(props.icon) ? props.icon : 'board'} />
        {props.title}
      </span>
      <small>{props.detail}</small>
      {fen ? <MiniBoard fen={fen} orientation={fen.split(' ')[1] === 'b' ? 'black' : 'white'} /> : null}
      <span className="foco-btn" aria-hidden="true">
        {t('trilha.home.play')}
      </span>
    </UiLink>
  )
}

/** O resumo da trilha na tela inicial: o nível atual e quantas lições dele já foram concluídas. */
export function TrailSummaryCard() {
  const trail = useTrail()
  const snapshot = useSnapshot()
  if (!trail.data || snapshot.lessons.total === 0) return null

  const levels = snapshot.lessons.levels.filter((level) => level.total > 0)
  const current = levels.find((level) => !level.complete) ?? levels[levels.length - 1]
  if (!current) return null
  const title = trail.data.levels.find((level) => level.id === current.id)?.title ?? current.id

  return (
    <Card>
      <div className="row sp">
        <h2 className="home-card-title">
          <Icon name="trail" />
          {t('trilha.home.summary')}
        </h2>
        <span className="mut">
          {t('trilha.home.summaryLevel', { level: title, done: current.done, total: current.total })}
        </span>
      </div>
      <ProgressBar className="trail-bar" value={current.done} max={current.total} label={t('trilha.progress')} />
    </Card>
  )
}
