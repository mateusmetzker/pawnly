import { t } from '../../lib/i18n'
import { updateSettings, useSettings } from '../../lib/settings'
import { Card, CtaButton, Icon, PIP_MOODS, Pip, Switch } from '../../ui'
import { Deck } from './Deck'
import { LessonDemo } from './demos'
import { APP, useAppPath } from './links'
import { Note, Phone } from './mock'
import { Rich } from './Rich'

/** A lição ao vivo, a seção do Pip e o cabeçalho de seção. */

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

/** As aberturas que o app ensina: a aula falada, o que há de cada lado e o nome na partida. */
export function OpeningsSection() {
  const appPath = useAppPath()
  return (
    <section id="aberturas" className="sec">
      <div className="wrap">
        <SectionHead title={t('landing.aberturas.title')} lead={t('landing.aberturas.lead')} />
        <div className="abre">
          {(['e4', 'd4', 'white', 'against', 'game'] as const).map((item) => (
            <Card key={item}>
              <Note base={`landing.aberturas.${item}`} />
            </Card>
          ))}
        </div>
        <div className="dcta">
          <CtaButton arrow to={appPath(APP.openings)}>
            {t('landing.aberturas.cta')}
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
