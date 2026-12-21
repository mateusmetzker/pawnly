import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { t } from '../../lib/i18n'
import { updateSettings, useSettings } from '../../lib/settings'
import { CtaButton, cx, Icon, type IconName, Mark, PIP_MOODS, Pip, Switch, Tag } from '../../ui'
import { LessonDemo, OpeningDemo } from './demos'
import { APP, useAppPath } from './links'
import { MockHome, Note, Phone, Win } from './mock'
import { Rich } from './Rich'

/** As primeiras seções da apresentação: topo, faixa de chips, a lição ao vivo, a visão geral e o Pip. */

export interface SectionHeadProps {
  id?: string
  tag?: string
  /** O título; o trecho entre `**` vira o marca-texto Volt. */
  title: string
  lead?: string
  center?: boolean
}

/** Cabeçalho de seção (`.head`): etiqueta, título e uma frase. */
export function SectionHead({ id, tag, title, lead, center }: SectionHeadProps) {
  return (
    <div className={cx('head', center && 'c', 'rv')} id={id}>
      {tag !== undefined ? <Tag>{tag}</Tag> : null}
      <h2>
        <Rich text={title} as="em" />
      </h2>
      {lead !== undefined ? <p className="lead">{lead}</p> : null}
    </div>
  )
}

/** Halo Volt de fundo de uma seção clara. */
export function Amb({ x, y, size }: { x: string; y: string; size: string }) {
  return <i className="amb" style={{ '--x': x, '--y': y, '--s': size } as CSSProperties} />
}

const CHIPS = [
  { id: 'lesson', icon: 'check', look: undefined, place: 'c1' },
  { id: 'streak', icon: 'flame', look: 'k', place: 'c2' },
  { id: 'mate', icon: 'target', look: undefined, place: 'c3' },
  { id: 'cpu', icon: 'shuffle', look: 'k', place: 'c4' },
  { id: 'offline', icon: 'wifioff', look: 'g', place: 'c5' },
] as const satisfies readonly { id: string; icon: IconName; look: string | undefined; place: string }[]

const TRUST = ['free', 'ads', 'offline'] as const

export function Hero() {
  return (
    <section id="inicio" className="hero">
      <div className="wrap hc">
        <Tag>{t('landing.hero.tag')}</Tag>
        <h1>
          <Rich text={t('landing.hero.title')} as="em" />
        </h1>
        <div className="stage" data-live="">
          <div className="halo" />
          <Win deco theme="light" url={t('landing.desktop.windows.opening.url')} side="openings">
            <OpeningDemo wide seen={[0, 1]} arrow="c4f7" />
          </Win>
          <Phone deco className="ph-hero" tabs="home">
            <MockHome />
          </Phone>
          <div className="phs" />
          {CHIPS.map((chip) => (
            <div key={chip.id} className={cx('chip', chip.place)}>
              <span className={cx('ico', chip.look)}>
                <Icon name={chip.icon} />
              </span>
              <span>
                <b>{t(`landing.hero.chips.${chip.id}.title`)}</b>
                {t(`landing.hero.chips.${chip.id}.text`)}
              </span>
            </div>
          ))}
        </div>
        <p className="lead">{t('landing.hero.lead')}</p>
        <div className="ctas">
          <CtaButton arrow to={APP.home}>
            {t('landing.hero.start')}
          </CtaButton>
          <CtaButton variant="ghost" icon="play" to="#telas">
            {t('landing.hero.screens')}
          </CtaButton>
        </div>
        <ul className="trust">
          {TRUST.map((item) => (
            <li key={item}>
              <span className="ck">
                <Icon name="check" />
              </span>
              {t(`landing.hero.trust.${item}`)}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

interface MarqueeItem {
  id: string
  icon: IconName
  dark?: boolean
}

const MARQUEE_A: readonly MarqueeItem[] = [
  { id: 'lessons', icon: 'cap' },
  { id: 'puzzles', icon: 'puzzle' },
  { id: 'openings', icon: 'book', dark: true },
  { id: 'levels', icon: 'knight' },
  { id: 'streak', icon: 'flame' },
  { id: 'offline', icon: 'wifioff' },
  { id: 'hint', icon: 'bulb', dark: true },
  { id: 'pwa', icon: 'download' },
  { id: 'themes', icon: 'moon' },
]

const MARQUEE_B: readonly MarqueeItem[] = [
  { id: 'mascot', icon: 'smile', dark: true },
  { id: 'mate', icon: 'target' },
  { id: 'moves', icon: 'list' },
  { id: 'typed', icon: 'keyboard' },
  { id: 'open', icon: 'code', dark: true },
  { id: 'takeback', icon: 'undo' },
  { id: 'sync', icon: 'sync' },
  { id: 'guest', icon: 'user' },
  { id: 'ads', icon: 'heart', dark: true },
]

/** Uma fila da faixa; os itens vão duas vezes para o laço não ter emenda (a segunda, fora dos leitores de tela). */
function MarqueeRow({ items, reverse }: { items: readonly MarqueeItem[]; reverse?: boolean }) {
  const chips = (copy: boolean) =>
    items.map((item) => (
      <span key={`${item.id}:${copy}`} className={item.dark ? 'k' : undefined} aria-hidden={copy || undefined}>
        <Icon name={item.icon} />
        {t(`landing.marquee.${item.id}`)}
      </span>
    ))
  return (
    <div className={cx('mq-row', reverse && 'r')}>
      {chips(false)}
      {chips(true)}
    </div>
  )
}

export function Marquee() {
  return (
    <section className="mq" data-live="" aria-label={t('landing.marquee.label')}>
      <MarqueeRow items={MARQUEE_A} />
      <MarqueeRow items={MARQUEE_B} reverse />
    </section>
  )
}

export function LessonSection() {
  const appPath = useAppPath()
  return (
    <section id="licao" className="sec dark">
      <div className="wrap">
        <SectionHead center tag={t('landing.demo.tag')} title={t('landing.demo.title')} lead={t('landing.demo.lead')} />
        <div className="dgrid">
          <div className="tcol">
            <Note variant="n" icon="board" base="landing.demo.notes.board" />
            <Note variant="n" icon="tap" base="landing.demo.notes.tap" />
            <Note variant="n" icon="keyboard" base="landing.demo.notes.typed" />
          </div>
          <div className="dphone rv">
            <Phone>
              <LessonDemo />
            </Phone>
            <p className="play">
              <i>
                <Icon name="tap" />
              </i>
              {t('landing.demo.play')}
            </p>
          </div>
          <div className="tcol">
            <Note variant="n" icon="bulb" base="landing.demo.notes.hint" />
            <Note variant="n" icon="smile" base="landing.demo.notes.mascot" />
            <Note variant="n" icon="flame" base="landing.demo.notes.day" />
          </div>
        </div>
        <div className="dcta">
          <CtaButton variant="volt" arrow to={appPath(APP.puzzles)}>
            {t('landing.demo.puzzle')}
          </CtaButton>
          <CtaButton variant="ghost" icon="phone" to="#telas">
            {t('landing.demo.screens')}
          </CtaButton>
        </div>
      </div>
    </section>
  )
}

const ORBIT = [
  { id: 'lessons', icon: 'cap', angle: 0 },
  { id: 'puzzles', icon: 'puzzle', angle: 60 },
  { id: 'openings', icon: 'book', angle: 120 },
  { id: 'play', icon: 'knight', angle: 180 },
  { id: 'progress', icon: 'chart', angle: 240 },
  { id: 'streak', icon: 'flame', angle: 300 },
] as const satisfies readonly { id: string; icon: IconName; angle: number }[]

const WHO = [
  { id: 'new', icon: 'cap' },
  { id: 'grow', icon: 'target' },
  { id: 'repertoire', icon: 'book' },
  { id: 'play', icon: 'knight' },
] as const satisfies readonly { id: string; icon: IconName }[]

/** A frase que acende palavra por palavra conforme a página rola. */
function Scrub({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null)
  const words = text.trim().split(/\s+/)
  const [lit, setLit] = useState(0)

  useEffect(() => {
    const measure = () => {
      const node = ref.current
      if (!node) return
      const box = node.getBoundingClientRect()
      const progress = (window.innerHeight * 0.88 - box.top) / (window.innerHeight * 0.5 + box.height)
      setLit(Math.round(Math.max(0, Math.min(1, progress)) * words.length))
    }
    measure()
    window.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      window.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
    }
  }, [words.length])

  return (
    <p className="scrub" ref={ref}>
      {words.map((word, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: UI-07 - palavras de uma frase fixa; a posição é a identidade
        <span key={index} className={index < lit ? 'on' : undefined}>
          {word}{' '}
        </span>
      ))}
    </p>
  )
}

export function Overview() {
  return (
    <section id="recursos" className="sec">
      <Amb x="12%" y="8%" size="620px" />
      <div className="wrap">
        <div className="ofa glass rv">
          <div className="tx">
            <Tag>{t('landing.overview.tag')}</Tag>
            <h2>{t('landing.overview.title')}</h2>
            <p className="lead">{t('landing.overview.lead')}</p>
            <CtaButton arrow to="#telas">
              {t('landing.overview.cta')}
            </CtaButton>
          </div>
          <div className="orb" data-live="" aria-hidden="true">
            <i className="ring" />
            <i className="ring r2" />
            <div className="ctr">
              <Mark />
              <b>{t('ui.brand.name')}</b>
              <small>{t('landing.overview.center')}</small>
            </div>
            {ORBIT.map((item, index) => (
              <div
                key={item.id}
                className="tl"
                style={{ '--a': `${item.angle}deg`, '--d': `${(index + 1) / 10}s` } as CSSProperties}
              >
                <span className={cx('ico', item.id !== 'streak' && 'k')}>
                  <Icon name={item.icon} />
                </span>
                {t(`landing.overview.orbit.${item.id}`)}
              </div>
            ))}
          </div>
        </div>
        <div className="who">
          {WHO.map((item) => (
            <div key={item.id} className="wh glass rv">
              <span className="ico lg">
                <Icon name={item.icon} />
              </span>
              <h3>{t(`landing.overview.who.${item.id}.title`)}</h3>
              <p>{t(`landing.overview.who.${item.id}.text`)}</p>
            </div>
          ))}
        </div>
        <Scrub text={t('landing.overview.scrub')} />
      </div>
    </section>
  )
}

const ABOVE_GRID: CSSProperties = { marginTop: '12px' }

export function Mascot() {
  const settings = useSettings()
  return (
    <section id="mascote" className="sec dark">
      <div className="wrap">
        <SectionHead tag={t('landing.mascot.tag')} title={t('landing.mascot.title')} lead={t('landing.mascot.lead')} />
        <div className="bento m3">
          {PIP_MOODS.map((mood) => (
            <article key={mood} className="bx pcd rv">
              <Pip mood={mood} size="lg" />
              <h3>{t(`landing.mascot.moods.${mood}.title`)}</h3>
              <p>{t(`landing.mascot.moods.${mood}.text`)}</p>
              <p className="qt">
                <Icon name="chat" />
                {t(`landing.mascot.moods.${mood}.pip`)}
              </p>
            </article>
          ))}
        </div>
        <div className="bento m2" style={ABOVE_GRID}>
          <div className="bx rv">
            <h3>
              <span className="ico n">
                <Icon name="chat" />
              </span>
              {t('landing.mascot.speech.title')}
            </h3>
            <ul className="rules">
              {(['one', 'calm', 'text'] as const).map((rule) => (
                <li key={rule}>
                  <span className="ck">
                    <Icon name="check" />
                  </span>
                  {t(`landing.mascot.speech.${rule}`)}
                </li>
              ))}
            </ul>
            <Switch
              checked={settings.showPip}
              onChange={(showPip) => updateSettings({ showPip })}
              label={t('landing.mascot.speech.toggle')}
              hint={t('landing.mascot.speech.toggleHint')}
            />
          </div>
          <div className="bx rv">
            <h3>
              <span className="ico n">
                <Icon name="spark" />
              </span>
              {t('landing.mascot.motion.title')}
            </h3>
            <div className="anim">
              <Pip mood="feliz" size="lg" />
              <p>{t('landing.mascot.motion.text')}</p>
            </div>
            <ul className="rules">
              {(['colors', 'shape'] as const).map((rule) => (
                <li key={rule}>
                  <span className="ck">
                    <Icon name="check" />
                  </span>
                  {t(`landing.mascot.motion.${rule}`)}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="notes two">
          <Note variant="n" icon="pawn" base="landing.mascot.notes.pawn" />
          <Note variant="n" icon="smile" base="landing.mascot.notes.moods" />
          <Note variant="n" icon="a11y" base="landing.mascot.notes.speech" />
          <Note variant="n" icon="zzz" base="landing.mascot.notes.still" />
        </div>
      </div>
    </section>
  )
}
