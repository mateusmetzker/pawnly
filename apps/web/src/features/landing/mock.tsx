import { type ReactNode, useState } from 'react'
import { t } from '../../lib/i18n'
import { ActionRow, Card, cx, Icon, type IconName, Mark, Pill, PipSay, ProgressBar } from '../../ui'

/**
 * As molduras das telas de exemplo da apresentação: o celular (`.iph`) e a janela de computador
 * (`.win`), com as abas e a barra lateral de mentira que levam às seções da própria página.
 * O que vai dentro são os componentes do kit, os mesmos do app.
 */

const DAYS = Array.from({ length: 35 }, (_, day) => day)
const WEEKDAYS = DAYS.slice(0, 7)

/** Barra de status do celular: a ilha, a hora e os sinais. Só enfeite. */
function StatusBar() {
  return (
    <>
      <div className="isl" />
      <div className="sb" aria-hidden="true">
        <span>{t('landing.mock.clock')}</span>
        <svg className="sbi" viewBox="0 0 66 12" focusable="false">
          <rect x="0" y="8" width="3" height="4" rx=".8" />
          <rect x="4.6" y="5.6" width="3" height="6.4" rx=".8" />
          <rect x="9.2" y="3" width="3" height="9" rx=".8" />
          <rect x="13.8" y=".4" width="3" height="11.6" rx=".8" />
          <path d="M30 2.2c2.6 0 5 1 6.8 2.7l-1.3 1.4A8 8 0 0 0 30 4.1a8 8 0 0 0-5.5 2.2l-1.3-1.4A9.9 9.9 0 0 1 30 2.2zm0 3.8c1.6 0 3 .6 4.1 1.6l-1.4 1.4a3.9 3.9 0 0 0-5.4 0l-1.4-1.4A5.9 5.9 0 0 1 30 6zm0 3.6c.6 0 1.1.2 1.5.6L30 11.8l-1.5-1.6c.4-.4.9-.6 1.5-.6z" />
          <rect x="43.6" y=".9" width="19" height="10.2" rx="3" fill="none" stroke="currentColor" strokeOpacity=".45" />
          <rect x="45.3" y="2.6" width="15.6" height="6.8" rx="1.6" />
          <path d="M64 4.2c.8.3 1.3 1 1.3 1.8s-.5 1.5-1.3 1.8z" opacity=".5" />
        </svg>
      </div>
    </>
  )
}

const TABS = [
  { id: 'home', icon: 'home', href: '#inicio' },
  { id: 'trail', icon: 'trail', href: '#trilha' },
  { id: 'train', icon: 'target', href: '#puzzle-s' },
  { id: 'progress', icon: 'chart', href: '#progresso' },
] as const satisfies readonly { id: string; icon: IconName; href: string }[]

export type MockTab = (typeof TABS)[number]['id']

/** As quatro abas do app; cada uma leva à seção da página que mostra aquela área. */
function MockTabs({ current }: { current: MockTab }) {
  return (
    <nav className="tabs" aria-label={t('landing.mock.tabs.label')}>
      {TABS.map((tab) => (
        <a key={tab.id} href={tab.href} aria-current={tab.id === current ? 'page' : undefined}>
          <Icon name={tab.icon} />
          {t(`landing.mock.tabs.${tab.id}`)}
        </a>
      ))}
    </nav>
  )
}

/** O miolo de uma tela de celular: barra de status, corpo, abas e a barra de gesto. */
export function Screen({ tabs, children }: { tabs?: MockTab; children: ReactNode }) {
  return (
    <>
      <StatusBar />
      <div className="body">{children}</div>
      {tabs ? <MockTabs current={tabs} /> : null}
      <i className="hbar" />
    </>
  )
}

export interface PhoneProps {
  /** Tema fixo da tela; sem ele, segue o da página. */
  theme?: 'light' | 'dark'
  /** Só enfeite: fora do teclado e dos leitores de tela. */
  deco?: boolean
  /** A aba marcada; sem ela a tela não tem abas. */
  tabs?: MockTab
  className?: string
  children: ReactNode
}

/** Moldura de celular com uma tela do app dentro. */
export function Phone({ theme, deco, tabs, className, children }: PhoneProps) {
  return (
    <div className={cx('iph', className)} data-theme={theme} aria-hidden={deco || undefined} inert={deco || undefined}>
      <div className="bez">
        <div className={cx('scr', deco && 'deco')}>
          <Screen tabs={tabs}>{children}</Screen>
        </div>
      </div>
    </div>
  )
}

const SIDE = [
  { id: 'home', icon: 'home', href: '#d-home' },
  { id: 'trail', icon: 'trail', href: '#d-licao' },
  { id: 'puzzles', icon: 'puzzle', href: '#d-puzzle' },
  { id: 'openings', icon: 'book', href: '#d-abertura' },
  { id: 'play', icon: 'knight', href: '#d-partida' },
  { id: 'progress', icon: 'chart', href: '#d-progresso' },
] as const satisfies readonly { id: string; icon: IconName; href: string }[]

export type MockSideItem = (typeof SIDE)[number]['id']

/** A barra lateral do app no desktop; cada item leva à janela daquela área. */
function MockSide({ current }: { current: MockSideItem }) {
  return (
    <aside className="side glass" aria-label={t('landing.mock.side.label')}>
      <a className="sbrand" href="#inicio" aria-label={t('ui.brand.home')}>
        <Mark />
        <b>{t('ui.brand.name')}</b>
      </a>
      <nav className="sn" aria-label={t('landing.mock.side.nav')}>
        {SIDE.map((item) => (
          <a key={item.id} href={item.href} aria-current={item.id === current ? 'page' : undefined}>
            <Icon name={item.icon} />
            {t(`landing.mock.side.${item.id}`)}
          </a>
        ))}
      </nav>
      <Card night className="sfoot">
        <div className="row">
          <span className="flm">
            <Icon name="flame" />
          </span>
          <div>
            <b>{t('landing.mock.side.streak')}</b>
            <br />
            <small>{t('landing.mock.side.goal')}</small>
          </div>
        </div>
      </Card>
      <div className="row suser">
        <span className="av">{t('landing.mock.side.initial')}</span>
        <span>
          <b>{t('landing.mock.side.name')}</b>
          <br />
          <small className="mut">{t('landing.mock.side.level')}</small>
        </span>
      </div>
    </aside>
  )
}

export interface WinProps {
  id?: string
  /** O tema com que a janela abre; o botão do canto troca. */
  theme: 'light' | 'dark'
  /** O texto da barra de endereço. */
  url: string
  /** O item marcado na barra lateral. */
  side: MockSideItem
  /** Só enfeite (a janela do topo): fora do teclado e dos leitores de tela, sem o botão de tema. */
  deco?: boolean
  children: ReactNode
}

/** Janela de computador com uma tela do app dentro: barra de título, barra lateral e conteúdo. */
export function Win({ id, theme: initial, url, side, deco, children }: WinProps) {
  const [theme, setTheme] = useState(initial)
  const dark = theme === 'dark'
  return (
    <div
      className={cx('win', !deco && 'rv')}
      id={id}
      data-theme={deco ? undefined : theme}
      aria-hidden={deco || undefined}
      inert={deco || undefined}
    >
      <div className="wbar">
        <span className="dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className="wt">
          <Icon name="lock" />
          {url}
        </span>
        {deco ? (
          <span />
        ) : (
          <button
            className="ib wsw"
            type="button"
            aria-pressed={dark}
            aria-label={t(dark ? 'landing.desktop.toLight' : 'landing.desktop.toDark')}
            onClick={() => setTheme(dark ? 'light' : 'dark')}
          >
            <Icon name={dark ? 'sun' : 'moon'} />
          </button>
        )}
      </div>
      <div className="app">
        <MockSide current={side} />
        <div className="wmain">{children}</div>
      </div>
    </div>
  )
}

export interface HeadProps {
  /** O que vem antes do título: quadrado de ícone ou a marca. */
  lead?: ReactNode
  title: ReactNode
  sub?: ReactNode
  /** O que vem depois: pílula, botão redondo, avatar. */
  children?: ReactNode
}

/** Cabeçalho de uma tela de exemplo (`.ah`). O título é `h4`: fica abaixo dos títulos da página. */
export function Head({ lead, title, sub, children }: HeadProps) {
  return (
    <div className="ah">
      {lead}
      <div className="tt">
        <h4>{title}</h4>
        {sub !== undefined ? <small>{sub}</small> : null}
      </div>
      {children}
    </div>
  )
}

/** A marca do Pawnly no tamanho do cabeçalho de tela. */
export function AppMark() {
  return (
    <span className="amk">
      <Mark />
    </span>
  )
}

/** A semana da sequência: `on` dias feitos, a partir de segunda; o domingo é hoje. */
export function Week({ on }: { on: number }) {
  return (
    <div className="week" aria-hidden="true">
      {WEEKDAYS.map((day) => (
        <span key={day}>
          {t(`landing.mock.weekday.${day}`)}
          <i className={day < on ? 'on' : day === 6 ? 'today' : undefined}>{day < on ? <Icon name="check" /> : null}</i>
        </span>
      ))}
    </div>
  )
}

export interface CalProps {
  days: number
  /** Os dias sem atividade, contados do mais antigo (0). O último dia é hoje. */
  off: readonly number[]
  label: string
}

/** Calendário de atividade: um quadrado por dia. */
export function Cal({ days, off, label }: CalProps) {
  return (
    <div className="cal" role="img" aria-label={label}>
      {DAYS.slice(0, days).map((day) => (
        <i key={day} className={day === days - 1 ? 'today' : off.includes(day) ? undefined : 'on'} />
      ))}
    </div>
  )
}

/** O gráfico dos últimos dez quebra-cabeças. O rating nunca cai (DA-01): a linha só sobe ou fica. */
export function Spark({ label }: { label: string }) {
  return (
    <svg className="spark" viewBox="-6 -2 212 52" role="img" aria-label={label}>
      <polyline
        points="0,40 22,36 44,36 66,28 88,28 110,22 132,22 154,14 176,14 200,8"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="200" cy="8" r="4.5" fill="var(--volt)" stroke="var(--ink)" strokeWidth="1.5" />
    </svg>
  )
}

export interface NoteProps {
  icon: IconName
  /** `k`: quadrado Ink, nas seções claras. `n`: Volt sobre noturno, nas faixas escuras. */
  variant?: 'k' | 'n'
  /** A chave i18n do recado, com `.title` e `.text`. */
  base: string
  /** Ocupa as duas colunas da grade de recados. */
  wide?: boolean
}

/** Recado com ícone, título e uma linha (`.it`). */
export function Note({ icon, variant = 'k', base, wide }: NoteProps) {
  return (
    <div className={cx('it', 'rv', wide && 'w2')}>
      <span className={cx('ico', variant)}>
        <Icon name={icon} />
      </span>
      <div>
        <b>{t(`${base}.title`)}</b>
        <p>{t(`${base}.text`)}</p>
      </div>
    </div>
  )
}

/** A tela inicial do app com dados de exemplo: saudação, Pip, sequência, atalhos e a trilha. */
export function MockHome() {
  return (
    <>
      <Head lead={<AppMark />} title={t('landing.mock.home.greeting')} sub={t('landing.mock.home.date')}>
        <div className="av">{t('landing.mock.side.initial')}</div>
      </Head>
      <PipSay mood="feliz">{t('landing.mock.home.pip')}</PipSay>
      <Card night>
        <div className="row sp">
          <div className="row">
            <span className="flm">
              <Icon name="flame" />
            </span>
            <div>
              <div className="big">{t('landing.mock.home.streak')}</div>
              <small>{t('landing.mock.home.streakLabel')}</small>
            </div>
          </div>
          <Pill volt>{t('landing.mock.home.goal')}</Pill>
        </div>
        <Week on={6} />
      </Card>
      <HomeShortcuts first="#licao" puzzle="#puzzle-s" opening="#abertura" play="#partida" />
      <Card>
        <div className="row sp">
          <h5>
            <Icon name="trail" />
            {t('landing.mock.home.trail')}
          </h5>
          <span className="mut">{t('landing.mock.home.trailLevel')}</span>
        </div>
        <ProgressBar className="gap" value={50} label={t('landing.trail.screen.progress')} />
      </Card>
    </>
  )
}

export interface HomeShortcutsProps {
  first?: string
  puzzle: string
  opening: string
  play: string
}

/** Os atalhos da tela inicial. `first` é a lição a continuar; sem ele, só os três de treino. */
export function HomeShortcuts({ first, puzzle, opening, play }: HomeShortcutsProps) {
  return (
    <>
      {first !== undefined ? (
        <ActionRow
          primary
          icon="knight"
          title={t('landing.mock.home.lesson')}
          subtitle={t('landing.mock.home.lessonText')}
          to={first}
        />
      ) : null}
      <ActionRow
        icon="puzzle"
        title={t('landing.mock.home.puzzle')}
        subtitle={t('landing.mock.home.puzzleText')}
        to={puzzle}
      />
      <ActionRow
        icon="book"
        title={t('landing.mock.home.opening')}
        subtitle={t('landing.mock.home.openingText')}
        to={opening}
      />
      <ActionRow
        icon="knight"
        title={t('landing.mock.home.play')}
        subtitle={t('landing.mock.home.playText')}
        to={play}
      />
    </>
  )
}
