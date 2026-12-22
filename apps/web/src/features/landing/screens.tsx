import type { CSSProperties, ReactNode } from 'react'
import { t } from '../../lib/i18n'
import { Card, Icon, type IconName, ListRow, type ListRowState, Pill, PipSay, ProgressBar } from '../../ui'
import { EmptyStates } from './closing'
import { Deck } from './Deck'
import { GameDemo, InstallDemo, OpeningDemo, PuzzleDemo } from './demos'
import { APP, useAppPath } from './links'
import { AppMark, Cal, Head, Note, Phone, Week } from './mock'
import { Rich } from './Rich'
import { SectionHead } from './sections'

/** As telas do app, em abas: o celular de um lado e o que a área faz do outro. */

interface StepProps {
  /** A chave i18n da aba: `.heading`, `.text`, `.notes.*`. */
  base: string
  notes: readonly string[]
  children: ReactNode
}

/** O celular de um lado e o que a área faz do outro. */
function Step({ base, notes, children }: StepProps) {
  return (
    <div className="step">
      <div className="phonewrap">{children}</div>
      <div className="tx">
        <h3>
          <Rich text={t(`${base}.heading`)} as="em" />
        </h3>
        <p>{t(`${base}.text`)}</p>
        <div className="notes">
          {notes.map((note) => (
            <Note key={note} base={`${base}.notes.${note}`} />
          ))}
        </div>
      </div>
    </div>
  )
}

export interface TrailRow {
  id: string
  icon: IconName
  state: ListRowState
}

/** As lições de exemplo da trilha, do Iniciante. */
export const TRAIL_ROWS: readonly TrailRow[] = [
  { id: 'pieces', icon: 'pawn', state: 'done' },
  { id: 'capture', icon: 'shield', state: 'done' },
  { id: 'knight', icon: 'knight', state: 'current' },
  { id: 'check', icon: 'king', state: 'default' },
  { id: 'mate', icon: 'crown', state: 'locked' },
  { id: 'mate1', icon: 'target', state: 'locked' },
]

const NEXT_LEVEL_ROWS: readonly TrailRow[] = [
  { id: 'fork', icon: 'target', state: 'locked' },
  { id: 'pin', icon: 'bolt', state: 'locked' },
]

/** Uma lição da trilha de exemplo. A bloqueada diz o que vem antes, sem o relógio. */
export function TrailLesson({ row }: { row: TrailRow }) {
  return (
    <ListRow
      icon={row.icon}
      state={row.state}
      title={t(`landing.trail.screen.lessons.${row.id}.title`)}
      subtitle={t(`landing.trail.screen.lessons.${row.id}.text`)}
      subtitleIcon={row.state === 'locked' ? undefined : 'clock'}
      trailing={row.state === 'done' ? 'check' : row.state === 'locked' ? 'lock' : 'arrow'}
    />
  )
}

/** O título de um nível da trilha, com a contagem ao lado. */
export function LevelHead({ title, count }: { title: string; count: string }) {
  return (
    <div className="lvlh">
      <span>
        <Icon name="level" />
        {title}
      </span>
      <span className="mut">{count}</span>
    </div>
  )
}

function TrailStep() {
  return (
    <Step base="landing.trail" notes={['levels', 'lock', 'resume']}>
      <Phone tabs="trail">
        <Head lead={<AppMark />} title={t('landing.trail.screen.title')} sub={t('landing.trail.screen.count')}>
          <Pill volt icon="cap">
            {t('landing.trail.screen.level')}
          </Pill>
        </Head>
        <Card>
          <div className="row sp">
            <b>{t('landing.trail.screen.progress')}</b>
            <span className="mut">{t('landing.trail.screen.percent')}</span>
          </div>
          <ProgressBar className="gap" value={17} label={t('landing.trail.screen.progress')} />
        </Card>
        <LevelHead title={t('landing.trail.screen.level')} count={t('landing.trail.screen.levelCount')} />
        {TRAIL_ROWS.slice(0, 5).map((row) => (
          <TrailLesson key={row.id} row={row} />
        ))}
        <LevelHead title={t('landing.trail.screen.next')} count={t('landing.trail.screen.locked')} />
        {NEXT_LEVEL_ROWS.map((row) => (
          <TrailLesson key={row.id} row={row} />
        ))}
      </Phone>
    </Step>
  )
}

function PuzzleStep() {
  return (
    <Step base="landing.puzzle" notes={['turn', 'retry', 'rating', 'source']}>
      <Phone tabs="train">
        <PuzzleDemo />
      </Phone>
    </Step>
  )
}

function OpeningStep() {
  return (
    <Step base="landing.opening" notes={['lesson', 'shuffle', 'name', 'why', 'book', 'seen']}>
      <Phone>
        <OpeningDemo />
      </Phone>
    </Step>
  )
}

function PlayStep() {
  return (
    <Step base="landing.play" notes={['levels', 'takeback', 'hint', 'engine']}>
      <Phone tabs="train">
        <GameDemo />
      </Phone>
    </Step>
  )
}

const STRETCH: CSSProperties = { alignItems: 'stretch' }
const HALF: CSSProperties = { flex: 1 }
const NUMBER: CSSProperties = { fontSize: '2em', margin: '.2em 0' }
const NUMBER_TAIL: CSSProperties = { fontSize: '.5em' }

/** A tela de progresso de exemplo, no celular. */
function ProgressScreen() {
  return (
    <>
      <Head lead={<AppMark />} title={t('landing.progress.screen.title')} sub={t('landing.progress.screen.synced')}>
        <Pill volt icon="check">
          {t('landing.progress.screen.upToDate')}
        </Pill>
      </Head>
      <PipSay mood="sono">{t('landing.progress.screen.pip.sleepy')}</PipSay>
      <Card night>
        <div className="row">
          <span className="flm">
            <Icon name="flame" />
          </span>
          <div>
            <div className="big">{t('landing.progress.screen.streak')}</div>
            <small>{t('landing.progress.screen.streakLabel')}</small>
          </div>
        </div>
        <Week on={6} />
      </Card>
      <Card>
        <div className="row sp">
          <h5>
            <Icon name="cap" />
            {t('landing.progress.screen.lessons')}
          </h5>
          <span className="mut">{t('landing.progress.screen.lessonsCount')}</span>
        </div>
        <ProgressBar className="gap" value={17} label={t('landing.trail.screen.progress')} />
      </Card>
      <div className="row" style={STRETCH}>
        <Card style={HALF}>
          <h5>
            <Icon name="puzzle" />
            {t('landing.progress.screen.puzzles')}
          </h5>
          <div className="big" style={NUMBER}>
            {t('landing.progress.screen.rating')}
          </div>
          <Pill volt>{t('landing.progress.screen.weekGain')}</Pill>
        </Card>
        <Card style={HALF}>
          <h5>
            <Icon name="book" />
            {t('landing.progress.screen.openings')}
          </h5>
          <div className="big" style={NUMBER}>
            {t('landing.progress.screen.openingsSeen')}
            <span className="mut" style={NUMBER_TAIL}>
              {' '}
              {t('landing.progress.screen.openingsTotal')}
            </span>
          </div>
          <Pill>{t('landing.progress.screen.openingsLabel')}</Pill>
        </Card>
      </div>
      <Card>
        <div className="row sp">
          <h5>
            <Icon name="calendar" />
            {t('landing.progress.screen.weeks')}
          </h5>
          <span className="mut">{t('landing.progress.screen.weeksCount')}</span>
        </div>
        <Cal days={28} off={[9, 20]} label={t('landing.progress.screen.weeksLabel')} />
      </Card>
    </>
  )
}

function ProgressStep() {
  return (
    <Step base="landing.progress" notes={['all', 'day', 'account', 'offline']}>
      <Phone tabs="progress">
        <ProgressScreen />
      </Phone>
    </Step>
  )
}

function InstallStep() {
  const appPath = useAppPath()
  return (
    <Step base="landing.install" notes={['steps', 'offline', 'notice', 'update']}>
      <Phone>
        <InstallDemo installTo={appPath(APP.install)} />
      </Phone>
    </Step>
  )
}

const PANES = [
  ['trilha', TrailStep],
  ['puzzle-s', PuzzleStep],
  ['abertura', OpeningStep],
  ['partida', PlayStep],
  ['progresso', ProgressStep],
  ['instalar', InstallStep],
  ['vazios', EmptyStates],
] as const

/** As telas do app, uma por aba. */
export function Screens() {
  return (
    <section id="trilha-s" className="sec">
      <div className="wrap">
        <SectionHead id="telas" title={t('landing.screens.title')} />
        <Deck
          rail
          label={t('landing.screens.label')}
          panes={PANES.map(([id, Pane]) => ({
            id,
            tab: t(`landing.screens.tabs.${id}`),
            meta: id === 'progresso' || id === 'vazios' ? undefined : t(`landing.screens.meta.${id}`),
            content: <Pane />,
          }))}
        />
      </div>
    </section>
  )
}
