import type { CSSProperties, ReactNode } from 'react'
import { t } from '../../lib/i18n'
import {
  Button,
  Card,
  CtaButton,
  cx,
  Icon,
  type IconName,
  IconSquare,
  OfflineNotice,
  Pill,
  Pip,
  PipEmpty,
} from '../../ui'
import { APP, useAppPath } from './links'
import { AppMark, Head, MockHome, Note, Phone, Week } from './mock'
import { Amb, SectionHead } from './sections'

/** As últimas seções: estados vazios, como começar, os dois temas, as dúvidas e a chamada final. */

function EmptyPhone({ caption, icon, children }: { caption: string; icon: IconName; children: ReactNode }) {
  return (
    <div className="rv">
      <div className="phonewrap">{children}</div>
      <p className="cap2">
        <Icon name={icon} />
        {caption}
      </p>
    </div>
  )
}

const NOTES_GAP: CSSProperties = { marginTop: '44px' }

export function EmptyStates() {
  const appPath = useAppPath()
  return (
    <section id="vazios" className="sec dark">
      <div className="wrap">
        <SectionHead
          center
          tag={t('landing.empty.tag')}
          title={t('landing.empty.title')}
          lead={t('landing.empty.lead')}
        />
        <div className="trio">
          <EmptyPhone icon="user" caption={t('landing.empty.new.caption')}>
            <Phone tabs="progress">
              <Head lead={<AppMark />} title={t('landing.progress.screen.title')} sub={t('landing.empty.new.subtitle')}>
                <Pill icon="user">{t('landing.empty.new.guest')}</Pill>
              </Head>
              <Card night>
                <div className="row">
                  <span className="flm">
                    <Icon name="flame" />
                  </span>
                  <div>
                    <div className="big">{t('landing.empty.new.streak')}</div>
                    <small>{t('landing.empty.new.streakLabel')}</small>
                  </div>
                </div>
                <Week on={0} />
              </Card>
              <PipEmpty mood="piscando" text={t('landing.empty.new.pip')} />
              <Button arrow to={appPath(APP.trail)}>
                {t('landing.empty.new.action')}
              </Button>
            </Phone>
          </EmptyPhone>
          <EmptyPhone icon="wifioff" caption={t('landing.empty.offline.caption')}>
            <Phone tabs="train">
              <OfflineNotice online={false} />
              <Head
                lead={<IconSquare icon="puzzle" variant="ink" />}
                title={t('landing.puzzle.screen.title')}
                sub={t('landing.empty.offline.subtitle')}
              />
              <PipEmpty mood="pensando" text={t('landing.empty.offline.pip')} />
              <Button icon="sync" to={appPath(APP.puzzles)}>
                {t('landing.empty.offline.action')}
              </Button>
            </Phone>
          </EmptyPhone>
          <EmptyPhone icon="knight" caption={t('landing.empty.games.caption')}>
            <Phone tabs="train">
              <Head
                lead={<IconSquare icon="knight" variant="ink" />}
                title={t('landing.play.screen.title')}
                sub={t('landing.empty.games.subtitle')}
              />
              <PipEmpty mood="feliz" text={t('landing.empty.games.pip')} />
              <Button arrow to={appPath(APP.play)}>
                {t('landing.empty.games.action')}
              </Button>
            </Phone>
          </EmptyPhone>
        </div>
        <div className="notes two" style={NOTES_GAP}>
          <Note variant="n" icon="smile" base="landing.empty.notes.mascot" />
          <Note variant="n" icon="sync" base="landing.empty.notes.error" />
        </div>
      </div>
    </section>
  )
}

const HOW = [
  { id: 'guest', icon: 'user' },
  { id: 'lesson', icon: 'cap' },
  { id: 'account', icon: 'mail' },
] as const satisfies readonly { id: string; icon: IconName }[]

const GUEST = [
  { id: 'all', ok: true },
  { id: 'streak', ok: true },
  { id: 'device', ok: false },
  { id: 'restart', ok: false },
] as const
const ACCOUNT = ['same', 'merge', 'private', 'delete'] as const

export function How() {
  return (
    <section id="como" className="sec">
      <Amb x="50%" y="0%" size="720px" />
      <div className="wrap">
        <SectionHead center title={t('landing.how.title')} lead={t('landing.how.lead')} />
        <div className="how">
          {HOW.map((step, index) => (
            <div key={step.id} className="hw glass rv">
              <span className="nb">{index + 1}</span>
              <span className="ico k xl">
                <Icon name={step.icon} />
              </span>
              <h3>{t(`landing.how.steps.${step.id}.title`)}</h3>
              <p>{t(`landing.how.steps.${step.id}.text`)}</p>
            </div>
          ))}
        </div>
        <div className="vs">
          <div className="vc a glass rv">
            <h3>
              <span className="ico g">
                <Icon name="user" />
              </span>
              {t('landing.how.guest.title')}
            </h3>
            <ul>
              {GUEST.map((item) => (
                <li key={item.id}>
                  <span className={item.ok ? 'ck' : 'xx'}>
                    <Icon name={item.ok ? 'check' : 'x'} />
                  </span>
                  {t(`landing.how.guest.${item.id}`)}
                </li>
              ))}
            </ul>
          </div>
          <div className="vc b rv">
            <h3>
              <span className="ico">
                <Icon name="shield" />
              </span>
              {t('landing.how.account.title')}
            </h3>
            <ul>
              {ACCOUNT.map((item) => (
                <li key={item}>
                  <span className="ck">
                    <Icon name="check" />
                  </span>
                  {t(`landing.how.account.${item}`)}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}

const THEMES = [
  { theme: 'light', icon: 'sun' },
  { theme: 'dark', icon: 'moon' },
] as const

export function Themes() {
  return (
    <section id="temas" className="sec dark">
      <div className="wrap">
        <SectionHead
          center
          tag={t('landing.themes.tag')}
          title={t('landing.themes.title')}
          lead={t('landing.themes.lead')}
        />
        <div className="pair">
          {THEMES.map(({ theme, icon }) => (
            <div key={theme} className="rv">
              <div className="phonewrap">
                <Phone theme={theme} tabs="home">
                  <MockHome />
                </Phone>
              </div>
              <p className="cap2">
                <Icon name={icon} />
                {t(`landing.themes.${theme}`)}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

const FAQ = [
  { id: 'paid', icon: 'heart' },
  { id: 'account', icon: 'user' },
  { id: 'offline', icon: 'wifioff' },
  { id: 'variation', icon: 'shuffle' },
  { id: 'streak', icon: 'flame' },
  { id: 'mobile', icon: 'phone' },
  { id: 'license', icon: 'scale' },
] as const satisfies readonly { id: string; icon: IconName }[]

export function Faq() {
  return (
    <section id="duvidas" className="sec">
      <Amb x="84%" y="30%" size="560px" />
      <div className="wrap">
        <SectionHead center title={t('landing.faq.title')} />
        <div className="faq">
          {FAQ.map((item) => (
            <details key={item.id} className="glass rv" name="faq">
              <summary>
                <span className="ico g">
                  <Icon name={item.icon} />
                </span>
                <span>{t(`landing.faq.${item.id}.q`)}</span>
                <span className="pm">
                  <Icon name="plus" />
                </span>
              </summary>
              <p>{t(`landing.faq.${item.id}.a`)}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}

const LAST_SECTION: CSSProperties = { marginBottom: '8px' }

export function Final() {
  const appPath = useAppPath()
  return (
    <section id="comecar" className="sec dark" style={LAST_SECTION}>
      <div className="wrap fin">
        <Pip mood="vitoria" className="rv" />
        <h2 className="rv">{t('landing.final.title')}</h2>
        <p className={cx('lead', 'rv')}>{t('landing.final.lead')}</p>
        <CtaButton variant="volt" arrow className="rv" to={appPath(APP.trail)}>
          {t('landing.final.cta')}
        </CtaButton>
      </div>
    </section>
  )
}
