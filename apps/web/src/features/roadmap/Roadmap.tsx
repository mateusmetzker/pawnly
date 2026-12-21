import './roadmap.css'
import { type Roadmap as RoadmapData, type RoadmapPhase, type RoadmapProgress, roadmapProgress } from '@pawnly/core'
import { type FormEvent, useState } from 'react'
import { LOCALE, t } from '../../lib/i18n'
import { appendEvent, useRoadmap, useSnapshot } from '../../lib/store'
import { Button, Card, cx, IconSquare, LoadState, PageHeader, ProgressBar, UiLink } from '../../ui'
import { phaseLine, rangeLine } from './phase'

const ROUTE = {
  licoes: '/app/trilha',
  'quebra-cabecas': '/app/quebra-cabecas',
  aberturas: '/app/aberturas',
  partida: '/app/jogar',
} as const

function Where({ roadmap, progress }: { roadmap: RoadmapData; progress: RoadmapProgress }) {
  const { rating } = useSnapshot().roadmap
  const [typed, setTyped] = useState('')
  const [problem, setProblem] = useState<'ratingInvalid' | 'saveFailed' | null>(null)

  const save = async (value: number) => {
    try {
      await appendEvent('roadmap.rating_set', { rating: value })
      setTyped('')
      setProblem(null)
    } catch {
      setProblem('saveFailed')
    }
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const value = Number(typed)
    if (Number.isInteger(value) && value >= 100 && value <= 3000) void save(value)
    else setProblem('ratingInvalid')
  }

  return (
    <Card className="roteiro-onde">
      <h2>{t('roadmap.where')}</h2>
      <b data-testid="roadmap-where">{phaseLine(roadmap, progress)}</b>
      <small>{rating === null ? t('roadmap.byGoals') : t('roadmap.byRating', { rating })}</small>
      <form onSubmit={submit} noValidate>
        <input
          className="fld"
          inputMode="numeric"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          aria-label={t('roadmap.rating')}
          placeholder={t('roadmap.rating')}
        />
        <Button fit type="submit">
          {t('roadmap.save')}
        </Button>
      </form>
      {rating === null ? null : (
        <Button variant="ghost" fit onClick={() => void save(0)}>
          {t('roadmap.clear')}
        </Button>
      )}
      {problem ? <small role="alert">{t(`roadmap.${problem}`)}</small> : null}
      <small>{roadmap.ratingNote}</small>
    </Card>
  )
}

function Goals({ phase, progress }: { phase: RoadmapPhase; progress: RoadmapProgress['phases'][number] }) {
  return (
    <ul className="roteiro-metas">
      {phase.goals.map((goal, index) => {
        const state = progress.goals[index]
        if (!state) return null
        const measured = state.current !== null
        return (
          <li key={goal.id}>
            <label className={cx(state.done && 'feita')}>
              <input
                type="checkbox"
                checked={state.done}
                disabled={measured}
                onChange={(event) =>
                  void appendEvent('roadmap.goal_marked', { goalId: goal.id, done: event.target.checked })
                }
              />
              <span>
                {goal.text}
                {measured ? (
                  <small>
                    {t('roadmap.measured', {
                      current: Math.min(state.current ?? 0, state.target ?? 0),
                      target: state.target ?? 0,
                    })}
                  </small>
                ) : null}
              </span>
            </label>
          </li>
        )
      })}
    </ul>
  )
}

function List({ title, items }: { title: string; items: string[] }) {
  return (
    <>
      <h3>{title}</h3>
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </>
  )
}

interface PhaseProps {
  phase: RoadmapPhase
  progress: RoadmapProgress['phases'][number]
  number: number
  current: boolean
}

function Phase({ phase, progress, number, current }: PhaseProps) {
  // Enquanto a pessoa não abre nem fecha, só a fase atual fica aberta, mesmo que ela mude depois da carga.
  const [choice, setChoice] = useState<boolean | null>(null)
  const open = choice ?? current
  const count = t('roadmap.count', { done: progress.done, total: progress.total })
  return (
    <details
      className={cx('card', 'roteiro-fase', current && 'atual')}
      open={open}
      data-testid={`roadmap-phase-${phase.id}`}
    >
      {/* O clique (e o Enter) no resumo decide; o navegador não abre sozinho. */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: `summary` já é um controle nativo */}
      <summary
        onClick={(event) => {
          event.preventDefault()
          setChoice(!open)
        }}
      >
        <span className="n">{number}</span>
        <span>
          <b>{phase.title}</b>
          <small>
            {rangeLine(phase)} · {count}
          </small>
        </span>
      </summary>
      <ProgressBar value={progress.done} max={progress.total} label={count} />
      <p>{phase.summary}</p>
      <h3>{t('roadmap.goals')}</h3>
      <Goals phase={phase} progress={progress} />
      <List title={t('roadmap.study')} items={phase.study} />
      <h3>{t('roadmap.volume')}</h3>
      <p>{phase.volume}</p>
      <h3>{t('roadmap.inApp')}</h3>
      {phase.inApp.length === 0 ? (
        <p>{t('roadmap.outOfApp')}</p>
      ) : (
        <ul className="roteiro-atalhos">
          {phase.inApp.map((item) => (
            <li key={item.action}>
              <UiLink className="pbtn gh fit" to={ROUTE[item.action]}>
                {t(`roadmap.action.${item.action}`)}
              </UiLink>
              <small>{item.text}</small>
            </li>
          ))}
        </ul>
      )}
      <List title={t('roadmap.outside')} items={phase.outside} />
      <List title={t('roadmap.books')} items={phase.books.map((book) => t('roadmap.book', { ...book }))} />
    </details>
  )
}

/** O roteiro do zero a Grande Mestre (RGM-02 a RGM-07). */
export function Roadmap() {
  const content = useRoadmap()
  const snapshot = useSnapshot()
  const roadmap = content.data
  if (!roadmap) return <LoadState state={content.state} onRetry={content.retry} />
  const progress = roadmapProgress(roadmap, snapshot)
  const checked = new Intl.DateTimeFormat(LOCALE, { timeZone: 'UTC' }).format(new Date(roadmap.checkedAt))

  return (
    <div className="roteiro">
      <PageHeader title={t('roadmap.title')} lead={<IconSquare icon="trophy" />} />
      <p>{roadmap.disclaimer}</p>
      <Where roadmap={roadmap} progress={progress} />
      {roadmap.phases.map((phase, index) => (
        <Phase
          key={phase.id}
          phase={phase}
          progress={progress.phases[index] as RoadmapProgress['phases'][number]}
          number={index + 1}
          current={index === progress.current}
        />
      ))}
      <Card>
        <h2>{roadmap.gm.title}</h2>
        <ul>
          {roadmap.gm.criteria.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p>{roadmap.gm.note}</p>
        <h3>{t('roadmap.sources')}</h3>
        <ul className="roteiro-fontes">
          {roadmap.gm.sources.map((source) => (
            <li key={source.url}>
              <a href={source.url} target="_blank" rel="noreferrer">
                {source.label}
              </a>
            </li>
          ))}
        </ul>
        <small>{t('roadmap.checked', { date: checked })}</small>
      </Card>
    </div>
  )
}
