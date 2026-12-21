import type { CSSProperties, ReactNode } from 'react'
import { t } from '../../lib/i18n'
import { Card, cx, Icon, type IconName, ListRow, type ListRowState, Pill, PipSay, ProgressBar } from '../../ui'
import { GameDemo, InstallDemo, OpeningDemo, PuzzleDemo } from './demos'
import { APP, useAppPath } from './links'
import { AppMark, Cal, Head, Note, type NoteProps, Phone, Week } from './mock'
import { Amb, SectionHead } from './sections'

/** As seções "uma área, uma tela": o celular de um lado e o que a área faz do outro. */

interface Point {
  id: string
  icon: IconName
}

interface StepNote {
  id: string
  icon: IconName
  wide?: boolean
}

interface StepProps {
  /** A chave i18n da seção: `.area`, `.heading`, `.text`, `.points.*`, `.notes.*`. */
  base: string
  /** O número da área, ou um ícone no lugar dele. */
  badge: ReactNode
  points: readonly Point[]
  notes: readonly StepNote[]
  noteLook: NoteProps['variant']
  /** O celular vai à direita. */
  reverse?: boolean
  children: ReactNode
}

function Step({ base, badge, points, notes, noteLook, reverse, children }: StepProps) {
  return (
    <div className={cx('step', reverse && 'rev')}>
      <div className="phonewrap rv">{children}</div>
      <div className="tx">
        <span className="ab rv">
          <i>{badge}</i>
          {t(`${base}.area`)}
        </span>
        <h2 className="rv">{t(`${base}.heading`)}</h2>
        <p className="rv">{t(`${base}.text`)}</p>
        <ul className="pts rv">
          {points.map((point) => (
            <li key={point.id}>
              <Icon name={point.icon} />
              {t(`${base}.points.${point.id}`)}
            </li>
          ))}
        </ul>
        <div className="notes two">
          {notes.map((note) => (
            <Note
              key={note.id}
              variant={noteLook}
              icon={note.icon}
              base={`${base}.notes.${note.id}`}
              wide={note.wide}
            />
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

export function TrailStep() {
  return (
    <section id="trilha" className="sec">
      <Amb x="88%" y="14%" size="560px" />
      <div className="wrap">
        <SectionHead
          id="telas"
          tag={t('landing.trail.tag')}
          title={t('landing.trail.title')}
          lead={t('landing.trail.lead')}
        />
        <Step
          base="landing.trail"
          badge={1}
          noteLook="k"
          points={[
            { id: 'iniciante', icon: 'cap' },
            { id: 'intermediario', icon: 'target' },
            { id: 'avancado', icon: 'trophy' },
          ]}
          notes={[
            { id: 'levels', icon: 'list' },
            { id: 'lock', icon: 'lock' },
            { id: 'resume', icon: 'undo', wide: true },
          ]}
        >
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
      </div>
    </section>
  )
}

export function PuzzleStep() {
  return (
    <section id="puzzle-s" className="sec t0">
      <Amb x="10%" y="30%" size="520px" />
      <div className="wrap">
        <Step
          reverse
          base="landing.puzzle"
          badge={2}
          noteLook="k"
          points={[
            { id: 'mate', icon: 'target' },
            { id: 'fork', icon: 'knight' },
            { id: 'pin', icon: 'bolt' },
          ]}
          notes={[
            { id: 'turn', icon: 'flag' },
            { id: 'retry', icon: 'undo' },
            { id: 'rating', icon: 'chart' },
            { id: 'source', icon: 'scale' },
          ]}
        >
          <Phone tabs="train">
            <PuzzleDemo />
          </Phone>
        </Step>
      </div>
    </section>
  )
}

export function OpeningStep() {
  return (
    <section id="abertura" className="sec dark">
      <div className="wrap">
        <Step
          reverse
          base="landing.opening"
          badge={3}
          noteLook="n"
          points={[
            { id: 'giuoco', icon: 'book' },
            { id: 'dois-cavalos', icon: 'knight' },
            { id: 'hungara', icon: 'shield' },
          ]}
          notes={[
            { id: 'shuffle', icon: 'shuffle' },
            { id: 'name', icon: 'flag' },
            { id: 'why', icon: 'chat' },
            { id: 'book', icon: 'undo' },
            { id: 'seen', icon: 'chart', wide: true },
          ]}
        >
          <Phone>
            <OpeningDemo />
          </Phone>
        </Step>
      </div>
    </section>
  )
}

export function PlayStep() {
  return (
    <section id="partida" className="sec">
      <Amb x="14%" y="26%" size="560px" />
      <div className="wrap">
        <Step
          base="landing.play"
          badge={4}
          noteLook="k"
          points={[
            { id: 'levels', icon: 'level' },
            { id: 'hint', icon: 'bulb' },
            { id: 'takeback', icon: 'undo' },
            { id: 'offline', icon: 'wifioff' },
          ]}
          notes={[
            { id: 'levels', icon: 'level' },
            { id: 'takeback', icon: 'undo' },
            { id: 'hint', icon: 'bulb' },
            { id: 'engine', icon: 'clock' },
          ]}
        >
          <Phone tabs="train">
            <GameDemo />
          </Phone>
        </Step>
      </div>
    </section>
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

export function ProgressStep() {
  return (
    <section id="progresso" className="sec t0">
      <Amb x="90%" y="36%" size="520px" />
      <div className="wrap">
        <Step
          reverse
          base="landing.progress"
          badge={5}
          noteLook="k"
          points={[
            { id: 'streak', icon: 'flame' },
            { id: 'level', icon: 'chart' },
            { id: 'sync', icon: 'sync' },
          ]}
          notes={[
            { id: 'all', icon: 'chart' },
            { id: 'day', icon: 'flame' },
            { id: 'account', icon: 'sync' },
            { id: 'offline', icon: 'wifioff' },
          ]}
        >
          <Phone tabs="progress">
            <ProgressScreen />
          </Phone>
        </Step>
      </div>
    </section>
  )
}

export function InstallStep() {
  const appPath = useAppPath()
  return (
    <section id="instalar" className="sec t0">
      <Amb x="12%" y="40%" size="520px" />
      <div className="wrap">
        <Step
          base="landing.install"
          badge={<Icon name="download" />}
          noteLook="k"
          points={[
            { id: 'android', icon: 'phone' },
            { id: 'ios', icon: 'phone' },
            { id: 'desktop', icon: 'monitor' },
          ]}
          notes={[
            { id: 'steps', icon: 'download' },
            { id: 'offline', icon: 'wifioff' },
            { id: 'notice', icon: 'wifi' },
            { id: 'update', icon: 'sync' },
          ]}
        >
          <Phone>
            <InstallDemo installTo={appPath(APP.install)} />
          </Phone>
        </Step>
      </div>
    </section>
  )
}
