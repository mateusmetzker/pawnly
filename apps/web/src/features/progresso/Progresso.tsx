import './progresso.css'
import type { Snapshot } from '@pawnly/core'
import { type ReactNode, useSyncExternalStore } from 'react'
import { hasText, t, tn } from '../../lib/i18n'
import { useSession } from '../../lib/session'
import { useOpenings, useSnapshot, useStoreStatus } from '../../lib/store'
import { useSyncStatus } from '../../lib/sync'
import {
  ActionRow,
  Button,
  Card,
  cx,
  Icon,
  LoadState,
  Mark,
  PageHeader,
  Pill,
  PipEmpty,
  type PipMood,
  PipSay,
  ProgressBar,
  WIDE_QUERY,
} from '../../ui'
import { headerView } from './header'

function subscribeWide(notify: () => void): () => void {
  if (typeof window.matchMedia !== 'function') return () => {}
  const media = window.matchMedia(WIDE_QUERY)
  media.addEventListener('change', notify)
  return () => media.removeEventListener('change', notify)
}

function isWide(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(WIDE_QUERY).matches
}

/** A tela larga do desktop (a mesma medida em que a casca troca as abas pela barra lateral). */
function useWide(): boolean {
  return useSyncExternalStore(subscribeWide, isWide, () => false)
}

/** Pessoa nova: nenhuma atividade concluída ainda (MAS-08). */
function isEmpty(snapshot: Snapshot): boolean {
  return (
    snapshot.streak.best === 0 &&
    snapshot.lessons.done === 0 &&
    snapshot.puzzles.solved === 0 &&
    snapshot.openings.seen === 0 &&
    snapshot.games.played === 0
  )
}

/** O Pip da tela: com sono quando a sequência espera a atividade de hoje (MAS-07). */
function pipFor(streak: Snapshot['streak']): { mood: PipMood; key: string } {
  if (streak.activeToday) return { mood: 'feliz', key: 'progresso.pip.activeToday' }
  if (streak.current > 0) return { mood: 'sono', key: 'progresso.pip.sleepy' }
  return { mood: 'piscando', key: 'progresso.pip.restart' }
}

function levelTitle(id: string): string {
  const key = `core.trailLevel.${id}`
  return hasText(key) ? t(key) : id
}

interface PanelProps {
  snapshot: Snapshot
  className?: string
}

/** O cartão noturno da sequência: o número, o recorde e a semana de segunda a domingo. */
function StreakPanel({ snapshot, className, children }: PanelProps & { children?: ReactNode }) {
  const { streak, week } = snapshot
  const activeDays = week.filter((day) => day.active).length
  return (
    <Card night className={className}>
      <div className="row">
        <span className="flm">
          <Icon name="flame" />
        </span>
        <div>
          <div className="big" data-testid="progress-streak">
            {streak.current}
          </div>
          <small data-testid="progress-streak-label">
            {streak.best > 0
              ? tn('progresso.streak.withBest', streak.current, { best: streak.best })
              : tn('progresso.streak.label', streak.current)}
          </small>
        </div>
      </div>
      <div className="week" role="img" aria-label={t('progresso.week.label', { count: activeDays })}>
        {week.map((day, index) => (
          <span key={day.date} aria-hidden="true">
            {t(`progresso.week.day.${index}`)}
            <i className={day.active ? 'on' : day.today ? 'today' : undefined} data-date={day.date}>
              {day.active ? <Icon name="check" /> : null}
            </i>
          </span>
        ))}
      </div>
      {children}
    </Card>
  )
}

/** Lições concluídas de total: uma barra só no celular, uma por nível da trilha no desktop. */
function LessonsPanel({ snapshot, byLevel }: PanelProps & { byLevel: boolean }) {
  const { done, total, levels } = snapshot.lessons
  return (
    <Card>
      <div className="row sp">
        <h2>
          <Icon name="cap" />
          {t('progresso.lessons.title')}
        </h2>
        <span className="mut" data-testid="progress-lessons">
          {t('progresso.count', { done, total })}
        </span>
      </div>
      {byLevel ? (
        <div className="stack">
          {levels
            .filter((level) => level.total > 0)
            .map((level) => {
              const title = levelTitle(level.id)
              return (
                <div key={level.id} className="progress-line">
                  <div className="row sp">
                    <b>{title}</b>
                    <span className="mut">{t('progresso.count', { done: level.done, total: level.total })}</span>
                  </div>
                  <ProgressBar
                    value={level.done}
                    max={level.total}
                    label={t('progresso.lessons.levelBar', { level: title })}
                  />
                </div>
              )
            })}
        </div>
      ) : (
        <ProgressBar className="progress-bar" value={done} max={total} label={t('progresso.lessons.bar')} />
      )}
    </Card>
  )
}

/** O rating de quebra-cabeças, o nível da pessoa (DA-02) e o ganho da semana. */
function PuzzlesPanel({ snapshot }: PanelProps) {
  const { puzzles, level } = snapshot
  return (
    <Card className="progress-stat">
      <h2>
        <Icon name="puzzle" />
        {t('progresso.puzzles.title')}
      </h2>
      <div className="big progress-num" data-testid="progress-rating">
        {puzzles.rating}
      </div>
      <small className="mut">{t('progresso.puzzles.level', { level, name: t(`core.level.${level}`) })}</small>
      {puzzles.solved === 0 ? (
        <Pill>{t('progresso.puzzles.initial')}</Pill>
      ) : (
        <Pill volt={puzzles.weekGain > 0}>{t('progresso.puzzles.weekGain', { gain: puzzles.weekGain })}</Pill>
      )}
    </Card>
  )
}

/** Variações de abertura vistas de total: o número no celular, uma barra por abertura no desktop. */
function OpeningsPanel({ snapshot, byOpening }: PanelProps & { byOpening: boolean }) {
  const { seen, total, items } = snapshot.openings
  const openings = useOpenings()
  if (!byOpening) {
    return (
      <Card className="progress-stat">
        <h2>
          <Icon name="book" />
          {t('progresso.openings.title')}
        </h2>
        <div className="big progress-num" data-testid="progress-openings">
          {seen}
          <span className="mut">{t('progresso.openings.of', { total })}</span>
        </div>
        <Pill>{t('progresso.openings.seen')}</Pill>
      </Card>
    )
  }
  return (
    <Card>
      <div className="row sp">
        <h2>
          <Icon name="book" />
          {t('progresso.openings.title')}
        </h2>
        <span className="mut" data-testid="progress-openings">
          {t('progresso.openings.count', { seen, total })}
        </span>
      </div>
      {openings.data ? null : <LoadState state={openings.state} onRetry={openings.retry} />}
      <div className="stack">
        {(openings.data?.openings ?? []).map((opening) => {
          const item = Object.hasOwn(items, opening.id) ? items[opening.id] : undefined
          const seenHere = item?.seen.length ?? 0
          const totalHere = item?.total ?? opening.variations.length
          return (
            <div key={opening.id} className="progress-line">
              <div className="row sp">
                <b>{opening.name}</b>
                <span className="mut">{t('progresso.count', { done: seenHere, total: totalHere })}</span>
              </div>
              <ProgressBar
                value={seenHere}
                max={totalHere}
                label={t('progresso.openings.bar', { name: opening.name })}
              />
            </div>
          )
        })}
      </div>
    </Card>
  )
}

const RESULTS = ['wins', 'draws', 'losses'] as const

/** Partidas contra o computador: jogadas, vitórias, empates e derrotas (DA-11). */
function GamesPanel({ snapshot }: PanelProps) {
  const { games } = snapshot
  return (
    <Card>
      <div className="row sp">
        <h2>
          <Icon name="knight" />
          {t('progresso.games.title')}
        </h2>
        <span className="mut">{tn('progresso.games.played', games.played)}</span>
      </div>
      <div className="progress-games">
        {RESULTS.map((result) => (
          <div key={result} data-testid={`progress-games-${result}`}>
            <div className="big progress-num">{games[result]}</div>{' '}
            <small className="mut">{tn(`progresso.games.${result}`, games[result])}</small>
          </div>
        ))}
      </div>
    </Card>
  )
}

/** O calendário dos últimos 35 dias, do mais antigo até hoje (DA-11). */
function CalendarPanel({ snapshot, className }: PanelProps) {
  const { calendar } = snapshot
  const activeDays = calendar.filter((day) => day.active).length
  const last = calendar.length - 1
  return (
    <Card className={className}>
      <div className="row sp">
        <h2>
          <Icon name="calendar" />
          {t('progresso.calendar.title', { total: calendar.length })}
        </h2>
        <span className="mut">{tn('progresso.calendar.count', activeDays)}</span>
      </div>
      <div
        className="cal"
        role="img"
        aria-label={t('progresso.calendar.label', { count: activeDays, total: calendar.length })}
      >
        {calendar.map((day, index) => (
          <i
            key={day.date}
            className={day.active ? 'on' : index === last ? 'today' : undefined}
            data-date={day.date}
            aria-hidden="true"
          />
        ))}
      </div>
    </Card>
  )
}

/** Convite calmo para o convidado que já tem progresso: a conta leva o progresso a outro aparelho. */
function GuestInvite({ className }: { className?: string }) {
  return (
    <Card className={cx('progress-invite', className)}>
      <p>{t('progresso.invite.text')}</p>
      <Button variant="ghost" fit icon="user" to="/app/criar-conta">
        {t('progresso.invite.action')}
      </Button>
    </Card>
  )
}

/**
 * A tela de progresso (PRG-04): sequência, semana, lições, rating de
 * quebra-cabeças e aberturas vistas, mais o recorde, o calendário, o ganho da
 * semana e as partidas (DA-11). Tudo sai do snapshot; nenhuma conta é feita aqui.
 */
export function Progresso() {
  const snapshot = useSnapshot()
  const status = useStoreStatus()
  const session = useSession()
  const sync = useSyncStatus()
  const wide = useWide()

  const empty = isEmpty(snapshot)
  const header = headerView({ session: session.status, sync, pending: status.pending, empty })
  const head = (
    <PageHeader
      className="progress-head"
      title={t('progresso.title')}
      subtitle={header.subtitle}
      lead={
        <span className="amk">
          <Mark />
        </span>
      }
      trailing={
        header.action ? (
          <Button variant="ghost" fit to={header.action.to}>
            {header.action.label}
          </Button>
        ) : header.pill ? (
          <Pill volt={header.pill.volt} icon={header.pill.icon}>
            {header.pill.label}
          </Pill>
        ) : null
      }
    />
  )

  if (!status.ready) {
    return (
      <>
        {head}
        <LoadState state="loading" />
      </>
    )
  }

  const pip = pipFor(snapshot.streak)
  const next = snapshot.lessons.next
  const emptyState = (
    <PipEmpty
      big={wide}
      mood="piscando"
      text={t('progresso.pip.empty')}
      action={{
        label: t('progresso.empty.action'),
        to: next === null ? '/app/trilha' : `/app/licao/${encodeURIComponent(next)}`,
      }}
    />
  )
  const invite = session.status === 'guest' && !empty

  if (wide) {
    return (
      <>
        {head}
        {empty ? emptyState : null}
        <div className="g3">
          <StreakPanel snapshot={snapshot} className={empty ? 's3' : 's2'}>
            {empty ? null : (
              <PipSay className="progress-night-pip" tone="night" mood={pip.mood}>
                {t(pip.key)}
              </PipSay>
            )}
          </StreakPanel>
          <PuzzlesPanel snapshot={snapshot} />
          <LessonsPanel snapshot={snapshot} byLevel />
          <OpeningsPanel snapshot={snapshot} byOpening />
          {empty ? null : <GamesPanel snapshot={snapshot} />}
          {empty ? null : <CalendarPanel snapshot={snapshot} className="s3" />}
          {empty ? null : <ActionRow icon="trophy" title={t('progresso.roadmap')} to="/app/roadmap" className="s3" />}
          {invite ? <GuestInvite className="s3" /> : null}
        </div>
      </>
    )
  }

  return (
    <>
      {head}
      {empty ? null : <PipSay mood={pip.mood}>{t(pip.key)}</PipSay>}
      <StreakPanel snapshot={snapshot} />
      {empty ? emptyState : null}
      <LessonsPanel snapshot={snapshot} byLevel={false} />
      <div className="progress-duo">
        <PuzzlesPanel snapshot={snapshot} />
        <OpeningsPanel snapshot={snapshot} byOpening={false} />
      </div>
      {empty ? null : <GamesPanel snapshot={snapshot} />}
      {empty ? null : <CalendarPanel snapshot={snapshot} />}
      {empty ? null : <ActionRow icon="trophy" title={t('progresso.roadmap')} to="/app/roadmap" />}
      {invite ? <GuestInvite /> : null}
    </>
  )
}
