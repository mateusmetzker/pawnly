import type { ReactNode } from 'react'
import { t } from '../../lib/i18n'
import { Button, Card, CtaButton, Icon, type IconName, IconSquare, OfflineNotice, Pill, Pip, PipEmpty } from '../../ui'
import { APP, useAppPath } from './links'
import { AppMark, Head, Note, Phone, Week } from './mock'
import { Rich } from './Rich'
import { SectionHead } from './sections'

/** A aba de estados vazios e as últimas seções: convidado e conta, dúvidas e a chamada final. */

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

export function EmptyStates() {
  const appPath = useAppPath()
  return (
    <div className="vz">
      <h3>
        <Rich text={t('landing.empty.title')} as="em" />
      </h3>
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
      <div className="notes two">
        <Note base="landing.empty.notes.mascot" />
        <Note base="landing.empty.notes.error" />
      </div>
    </div>
  )
}

const ROWS = [
  { id: 'all', guest: true },
  { id: 'streak', guest: true },
  { id: 'offline', guest: true },
  { id: 'devices', guest: false },
  { id: 'merge', guest: false },
  { id: 'delete', guest: false },
] as const

function Answer({ yes }: { yes: boolean }) {
  return (
    <span className={yes ? 'y' : 'n'} role="img" aria-label={t(yes ? 'landing.how.yes' : 'landing.how.no')}>
      {yes ? <Icon name="check" /> : '—'}
    </span>
  )
}

export function How() {
  return (
    <section id="como" className="sec">
      <div className="wrap">
        <SectionHead title={t('landing.how.title')} lead={t('landing.how.lead')} />
        <div className="tbl rv">
          <table>
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr">{t('landing.how.feature')}</span>
                </th>
                <th scope="col">{t('landing.how.guest')}</th>
                <th scope="col">{t('landing.how.account')}</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => (
                <tr key={row.id}>
                  <th scope="row">{t(`landing.how.rows.${row.id}`)}</th>
                  <td>
                    <Answer yes={row.guest} />
                  </td>
                  <td>
                    <Answer yes />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}

const FAQ = ['paid', 'account', 'offline', 'variation', 'streak', 'mobile', 'license'] as const

export function Faq() {
  return (
    <section id="duvidas" className="sec">
      <div className="wrap">
        <div className="head rv">
          <h2>{t('landing.faq.title')}</h2>
        </div>
        <div className="faq">
          {FAQ.map((id) => (
            <details key={id} name="faq">
              <summary>
                <span>{t(`landing.faq.${id}.q`)}</span>
                <span className="pm">
                  <Icon name="plus" />
                </span>
              </summary>
              <p>{t(`landing.faq.${id}.a`)}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}

export function Final() {
  const appPath = useAppPath()
  return (
    <section id="comecar" className="sec">
      <div className="wrap fin">
        <Pip mood="vitoria" className="rv" />
        <h2 className="rv">
          <Rich text={t('landing.final.title')} as="em" />
        </h2>
        <CtaButton arrow className="rv" to={appPath(APP.trail)}>
          {t('landing.final.cta')}
        </CtaButton>
      </div>
    </section>
  )
}
