import type { CSSProperties } from 'react'
import { t } from '../../lib/i18n'
import { ActionRow, Button, Card, Icon, IconSquare, Pill, PipEmpty, PipSay, ProgressBar } from '../../ui'
import { Deck } from './Deck'
import { GameDemo, InstallSteps, LessonDemo, OpeningDemo, PuzzleDemo } from './demos'
import { APP, useAppPath } from './links'
import { Cal, Head, HomeShortcuts, Spark, Week, Win } from './mock'
import { LevelHead, TRAIL_ROWS, TrailLesson } from './screens'
import { SectionHead } from './sections'

/** As telas de desktop: cada janela é uma tela do app, com a barra lateral de vidro e o tema próprio. */

function HomeWindow() {
  return (
    <>
      <Head title={t('landing.mock.home.greeting')} sub={t('landing.mock.home.date')}>
        <Pill volt icon="check">
          {t('landing.mock.home.goal')}
        </Pill>
      </Head>
      <PipSay mood="feliz">{t('landing.mock.home.pip')}</PipSay>
      <div className="cols2">
        <div className="panel">
          <ActionRow
            primary
            icon="knight"
            title={t('landing.mock.home.lesson')}
            subtitle={t('landing.mock.home.lessonText')}
            to="#d-licao"
          />
          <div className="sh">
            <span>
              <Icon name="trail" />
              {t('landing.mock.home.trail')}
            </span>
            <span className="mut">{t('landing.mock.home.trailCount')}</span>
          </div>
          <ProgressBar value={17} label={t('landing.trail.screen.progress')} />
          <LevelHead title={t('landing.trail.screen.level')} count={t('landing.trail.screen.levelCount')} />
          <div className="les2">
            {TRAIL_ROWS.map((row) => (
              <TrailLesson key={row.id} row={row} />
            ))}
          </div>
          <LevelHead title={t('landing.trail.screen.next')} count={t('landing.trail.screen.locked')} />
        </div>
        <aside className="panel">
          <Card night>
            <div className="row">
              <span className="flm">
                <Icon name="flame" />
              </span>
              <div>
                <div className="big">{t('landing.mock.home.streak')}</div>
                <small>{t('landing.mock.home.streakLabel')}</small>
              </div>
            </div>
            <Week on={6} />
          </Card>
          <HomeShortcuts puzzle="#d-puzzle" opening="#d-abertura" play="#d-partida" />
        </aside>
      </div>
    </>
  )
}

const BIG_NUMBER: CSSProperties = { fontSize: '2.4em', margin: '.2em 0' }
const BIG_ONLY: CSSProperties = { fontSize: '2.4em' }
const NUMBER_TAIL: CSSProperties = { fontSize: '.5em' }
const RESULTS: CSSProperties = { marginTop: '.6em', gap: '1.4em' }
const BELOW_WEEK: CSSProperties = { marginTop: '.9em' }
const CENTER: CSSProperties = { justifyContent: 'center' }
const END: CSSProperties = { justifyContent: 'flex-end' }

interface Bar {
  id: string
  percent: number
}

const LESSON_BARS: readonly Bar[] = [
  { id: 'iniciante', percent: 50 },
  { id: 'intermediario', percent: 0 },
  { id: 'avancado', percent: 0 },
]
const OPENING_BARS: readonly Bar[] = [
  { id: 'italiana', percent: 100 },
  { id: 'espanhola', percent: 25 },
  { id: 'siciliana', percent: 0 },
]
const RESULT_KEYS = ['wins', 'draws', 'losses'] as const

/** Uma lista de barras com nome e contagem (lições por nível, variações por abertura). */
function Bars({ base, bars }: { base: string; bars: readonly Bar[] }) {
  return (
    <div className="stack">
      {bars.map((bar) => (
        <div key={bar.id}>
          <div className="row sp">
            <b>{t(`${base}.${bar.id}.title`)}</b>
            <span className="mut">{t(`${base}.${bar.id}.text`)}</span>
          </div>
          <ProgressBar className="gap4" value={bar.percent} label={t(`${base}.${bar.id}.title`)} />
        </div>
      ))}
    </div>
  )
}

function ProgressWindow() {
  const base = 'landing.progress.screen'
  return (
    <>
      <Head title={t(`${base}.title`)} sub={t(`${base}.synced`)}>
        <Pill volt icon="check">
          {t(`${base}.upToDate`)}
        </Pill>
      </Head>
      <div className="g3">
        <PipSay card className="s3" mood="vitoria" tone="ok">
          {t(`${base}.pip.win`)}
        </PipSay>
        <Card night className="s2">
          <div className="row">
            <span className="flm">
              <Icon name="flame" />
            </span>
            <div>
              <div className="big">{t(`${base}.streak`)}</div>
              <small>{t(`${base}.streakLabel`)}</small>
            </div>
          </div>
          <Week on={6} />
          <div style={BELOW_WEEK}>
            <PipSay mood="sono" tone="night">
              {t(`${base}.pip.sleepy`)}
            </PipSay>
          </div>
        </Card>
        <Card>
          <h5>
            <Icon name="puzzle" />
            {t(`${base}.puzzles`)}
          </h5>
          <div className="big" style={BIG_NUMBER}>
            {t(`${base}.rating`)}
          </div>
          <Pill volt>{t(`${base}.weekGain`)}</Pill>
          <Spark label={t('landing.puzzle.screen.chartLabel')} />
        </Card>
        <Card>
          <div className="row sp">
            <h5>
              <Icon name="cap" />
              {t(`${base}.lessons`)}
            </h5>
            <span className="mut">{t(`${base}.lessonsCount`)}</span>
          </div>
          <Bars base={`${base}.levels`} bars={LESSON_BARS} />
        </Card>
        <Card>
          <div className="row sp">
            <h5>
              <Icon name="book" />
              {t(`${base}.openings`)}
            </h5>
            <span className="mut">{t(`${base}.openingsCount`)}</span>
          </div>
          <Bars base={`${base}.lines`} bars={OPENING_BARS} />
        </Card>
        <Card>
          <div className="row sp">
            <h5>
              <Icon name="knight" />
              {t(`${base}.games`)}
            </h5>
            <span className="mut">{t(`${base}.gamesCount`)}</span>
          </div>
          <div className="row" style={RESULTS}>
            {RESULT_KEYS.map((key) => (
              <div key={key}>
                <div className="big" style={BIG_ONLY}>
                  {t(`${base}.${key}Count`)}
                </div>
                <small className="mut">{t(`${base}.${key}`)}</small>
              </div>
            ))}
          </div>
        </Card>
        <Card className="s3">
          <div className="row sp">
            <h5>
              <Icon name="calendar" />
              {t(`${base}.days`)}
            </h5>
            <span className="mut">{t(`${base}.daysHint`)}</span>
          </div>
          <Cal days={35} off={[9, 20, 21]} label={t(`${base}.daysLabel`)} />
        </Card>
      </div>
    </>
  )
}

function EmptyWindow({ trailTo }: { trailTo: string }) {
  const base = 'landing.empty.new'
  return (
    <>
      <Head title={t('landing.progress.screen.title')} sub={t(`${base}.subtitle`)}>
        <Pill icon="user">{t(`${base}.guest`)}</Pill>
      </Head>
      <PipEmpty
        big
        mood="piscando"
        text={t(`${base}.pip`)}
        action={
          <div className="btns" style={CENTER}>
            <Button fit arrow to={trailTo}>
              {t(`${base}.action`)}
            </Button>
            <Button variant="ghost" fit icon="trail" to={trailTo}>
              {t(`${base}.trail`)}
            </Button>
          </div>
        }
      />
      <div className="g3">
        <Card>
          <h5>
            <Icon name="flame" />
            {t(`${base}.streakTitle`)}
          </h5>
          <div className="big" style={BIG_NUMBER}>
            {t(`${base}.streak`)}
          </div>
          <small className="mut">{t(`${base}.streakLabel`)}</small>
        </Card>
        <Card>
          <h5>
            <Icon name="puzzle" />
            {t('landing.progress.screen.puzzles')}
          </h5>
          <div className="big" style={BIG_NUMBER}>
            {t(`${base}.rating`)}
          </div>
          <small className="mut">{t(`${base}.ratingLabel`)}</small>
        </Card>
        <Card>
          <h5>
            <Icon name="cap" />
            {t('landing.progress.screen.lessons')}
          </h5>
          <div className="big" style={BIG_NUMBER}>
            {t(`${base}.lessons`)}
            <span className="mut" style={NUMBER_TAIL}>
              {' '}
              {t(`${base}.lessonsTotal`)}
            </span>
          </div>
          <small className="mut">{t(`${base}.lessonsLabel`)}</small>
        </Card>
      </div>
    </>
  )
}

function InstallWindow({ installTo, laterTo }: { installTo: string; laterTo: string }) {
  const base = 'landing.install.screen'
  return (
    <>
      <Head lead={<IconSquare icon="download" variant="ink" />} title={t(`${base}.title`)} sub={t(`${base}.desktop`)} />
      <Card className="idlg">
        <PipSay mood="feliz" size="xl">
          {t(`${base}.pip.desktop`)}
        </PipSay>
        <div className="stack">
          <InstallSteps platform="desktop" />
        </div>
        <div className="btns" style={END}>
          <Button variant="ghost" fit icon="x" to={laterTo}>
            {t(`${base}.later`)}
          </Button>
          <Button fit icon="download" to={installTo}>
            {t(`${base}.install`)}
          </Button>
        </div>
      </Card>
    </>
  )
}

export function Desktop() {
  const appPath = useAppPath()
  const windows = [
    { name: 'home', anchor: 'home', theme: 'light', side: 'home', screen: <HomeWindow /> },
    { name: 'lesson', anchor: 'licao', theme: 'dark', side: 'trail', screen: <LessonDemo wide /> },
    { name: 'opening', anchor: 'abertura', theme: 'light', side: 'openings', screen: <OpeningDemo wide /> },
    { name: 'puzzle', anchor: 'puzzle', theme: 'dark', side: 'puzzles', screen: <PuzzleDemo wide /> },
    { name: 'play', anchor: 'partida', theme: 'light', side: 'play', screen: <GameDemo wide /> },
    { name: 'progress', anchor: 'progresso', theme: 'dark', side: 'progress', screen: <ProgressWindow /> },
    {
      name: 'empty',
      anchor: 'vazio',
      theme: 'light',
      side: 'progress',
      screen: <EmptyWindow trailTo={appPath(APP.trail)} />,
    },
    {
      name: 'install',
      anchor: 'instalar',
      theme: 'dark',
      side: 'home',
      screen: <InstallWindow installTo={appPath(APP.install)} laterTo={APP.home} />,
    },
  ] as const
  return (
    <section id="desktop" className="sec">
      <div className="wrap">
        <SectionHead title={t('landing.desktop.title')} lead={t('landing.desktop.lead')} />
        <Deck
          label={t('landing.desktop.label')}
          panes={windows.map((item) => {
            const base = `landing.desktop.windows.${item.name}`
            return {
              id: `tela-${item.anchor}`,
              tab: t(`${base}.title`),
              content: (
                <div className="dsk">
                  <p className="dcap">{t(`${base}.text`)}</p>
                  <Win id={`d-${item.anchor}`} theme={item.theme} url={t(`${base}.url`)} side={item.side}>
                    {item.screen}
                  </Win>
                </div>
              ),
            }
          })}
        />
      </div>
    </section>
  )
}
