import { t } from '../../lib/i18n'
import { updateSettings, useSettings } from '../../lib/settings'
import { CtaButton, Icon, PIP_MOODS, Pip, Switch } from '../../ui'
import { Deck } from './Deck'
import { LessonDemo, OpeningDemo } from './demos'
import { APP, useAppPath } from './links'
import { MockHome, Note, Phone, Win } from './mock'
import { Rich } from './Rich'

/** As primeiras seções da apresentação (o topo e a lição ao vivo) e a do Pip. */

export interface SectionHeadProps {
  id?: string
  /** O título; o trecho entre `**` sai num segundo tom. */
  title: string
  lead?: string
}

/** Cabeçalho de seção (`.head`): o título à esquerda e uma frase ao lado. */
export function SectionHead({ id, title, lead }: SectionHeadProps) {
  return (
    <div className="head rv" id={id}>
      <h2>
        <Rich text={title} as="em" />
      </h2>
      {lead !== undefined ? <p className="lead">{lead}</p> : null}
    </div>
  )
}

export function Hero() {
  return (
    <section id="inicio" className="hero">
      <div className="wrap">
        <div className="htop">
          <h1>
            <Rich text={t('landing.hero.title')} as="em" />
          </h1>
          <div className="hside">
            <p className="lead">{t('landing.hero.lead')}</p>
            <div className="ctas">
              <CtaButton arrow to={APP.home}>
                {t('landing.hero.start')}
              </CtaButton>
              <CtaButton variant="ghost" to="#telas">
                {t('landing.hero.screens')}
              </CtaButton>
            </div>
            <p className="fine">{t('landing.hero.fine')}</p>
          </div>
        </div>
        <div className="stage">
          <Win deco theme="light" url={t('landing.desktop.windows.opening.url')} side="openings">
            <OpeningDemo wide seen={[0, 1]} arrow="c4f7" />
          </Win>
          <Phone deco className="ph-hero" tabs="home">
            <MockHome />
          </Phone>
        </div>
      </div>
    </section>
  )
}

export function LessonSection() {
  const appPath = useAppPath()
  return (
    <section id="licao" className="sec">
      <div className="wrap">
        <SectionHead title={t('landing.demo.title')} lead={t('landing.demo.lead')} />
        <div className="dgrid">
          <div className="tcol">
            <Note base="landing.demo.notes.board" />
            <Note base="landing.demo.notes.tap" />
            <Note base="landing.demo.notes.typed" />
          </div>
          <div className="dphone rv">
            <Phone>
              <LessonDemo />
            </Phone>
            <p className="play">{t('landing.demo.play')}</p>
          </div>
          <div className="tcol">
            <Note base="landing.demo.notes.hint" />
            <Note base="landing.demo.notes.mascot" />
            <Note base="landing.demo.notes.day" />
          </div>
        </div>
        <div className="dcta">
          <CtaButton arrow to={appPath(APP.puzzles)}>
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

export function Mascot() {
  const settings = useSettings()
  return (
    <section id="mascote" className="sec">
      <div className="wrap pipw">
        <div className="pipt rv">
          <h2>
            <Rich text={t('landing.mascot.title')} as="em" />
          </h2>
          <p className="lead">{t('landing.mascot.lead')}</p>
          <ul className="rules">
            {(['one', 'calm', 'text'] as const).map((rule) => (
              <li key={rule}>
                <Icon name="check" />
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
        <Deck
          label={t('landing.mascot.label')}
          panes={PIP_MOODS.map((mood) => ({
            id: `pip-${mood}`,
            tab: t(`landing.mascot.moods.${mood}.title`),
            content: (
              <div className="pipst pcd">
                <Pip mood={mood} size="lg" />
                <p className="qt">{t(`landing.mascot.moods.${mood}.pip`)}</p>
                <p className="when">{t(`landing.mascot.moods.${mood}.text`)}</p>
              </div>
            ),
          }))}
        />
      </div>
    </section>
  )
}
