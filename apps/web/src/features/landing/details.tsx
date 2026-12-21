import { LEVELS } from '@pawnly/core'
import { t } from '../../lib/i18n'
import { Icon, Pip } from '../../ui'
import { PieceShape } from '../../ui/Board/pieces'
import { MockHome, Screen } from './mock'
import { SectionHead } from './sections'

/**
 * O bento "os detalhes de cada tela": nove cartões noturnos, cada um com a micro-animação de um
 * recurso. As animações são CSS, em laço, e só rodam com o cartão na tela e com movimento permitido.
 */

/** Um pedaço de tabuleiro, só desenho: o cavalo salta e passa a atacar o peão. */
function SlidingPiece() {
  return (
    <svg className="mb" viewBox="0 0 80 40" aria-hidden="true" focusable="false">
      <defs>
        <pattern id="lp-checker" width="20" height="20" patternUnits="userSpaceOnUse">
          <rect width="20" height="20" className="ml" />
          <rect width="10" height="10" className="md" />
          <rect x="10" y="10" width="10" height="10" className="md" />
        </pattern>
      </defs>
      <rect width="80" height="40" fill="url(#lp-checker)" />
      <rect className="mh" x="50" y="30" width="10" height="10" />
      <rect className="mh" x="40" y="10" width="10" height="10" />
      <circle className="mt2" cx="45" cy="15" r="2.2" />
      <path className="mar" d="M41.2 13.1L29.1 7.1M29.1 7.1l1.65 2.5M29.1 7.1l3-.2" />
      <svg className="pcb" x="20" y="0" width="10" height="10" viewBox="0 0 40 40">
        <PieceShape type="p" />
      </svg>
      <g className="mn">
        <svg className="pcw" x="50" y="30" width="10" height="10" viewBox="0 0 40 40">
          <PieceShape type="n" />
        </svg>
      </g>
    </svg>
  )
}

const WEEK_DOTS = [1, 2, 3, 4, 5, 6] as const
const DEVICES = [
  { id: 'd1', bars: [1, 2, 3] },
  { id: 'd2', bars: [1, 2] },
  { id: 'd3', bars: [1, 2] },
] as const
const NOTICES = [
  { id: 'lesson', mood: 'feliz', when: 'now' },
  { id: 'level', mood: 'vitoria', when: 'now' },
  { id: 'sleepy', mood: 'sono', when: 'today' },
] as const

export function Details() {
  return (
    <section id="detalhes" className="sec dark">
      <div className="wrap">
        <SectionHead
          tag={t('landing.details.tag')}
          title={t('landing.details.title')}
          lead={t('landing.details.lead')}
        />
        <div className="bento">
          <div className="bx w2 rv" data-live="">
            <div className="art">
              <SlidingPiece />
            </div>
            <h3>{t('landing.details.slide.title')}</h3>
            <p>{t('landing.details.slide.text')}</p>
          </div>

          <div className="bx rv" data-live="">
            <div className="art">
              <div className="ringw">
                <svg viewBox="0 0 136 136" aria-hidden="true" focusable="false">
                  <circle className="tk" cx="68" cy="68" r="56" />
                  <circle className="pr" cx="68" cy="68" r="56" pathLength="1" />
                </svg>
                <div>
                  <b>{t('landing.details.ring.value')}</b>
                  <small>{t('landing.details.ring.label')}</small>
                </div>
              </div>
            </div>
            <h3>{t('landing.details.ring.title')}</h3>
            <p>{t('landing.details.ring.text')}</p>
          </div>

          <div className="bx tall rv" data-live="">
            <div className="dkp">
              <div className="iph" aria-hidden="true" inert>
                <div className="bez">
                  <div className="scr x2 deco">
                    <div className="lay" data-theme="light">
                      <Screen tabs="home">
                        <MockHome />
                      </Screen>
                    </div>
                    <div className="lay d" data-theme="dark">
                      <Screen tabs="home">
                        <MockHome />
                      </Screen>
                    </div>
                  </div>
                </div>
              </div>
              <div className="tgl" aria-hidden="true">
                <i />
                <Icon name="sun" />
                <Icon name="moon" />
              </div>
            </div>
            <h3>{t('landing.details.theme.title')}</h3>
            <p>{t('landing.details.theme.text')}</p>
          </div>

          <div className="bx rv" data-live="">
            <div className="art">
              <div className="sart">
                <div className="streak">
                  <span className="fl">
                    <Icon name="flame" />
                  </span>
                  <span>
                    <span className="cnt" aria-hidden="true">
                      <span>
                        <i>{t('landing.details.streak.before')}</i>
                        <i>{t('landing.details.streak.after')}</i>
                      </span>
                    </span>
                    <span className="sr">{t('landing.details.streak.after')}</span> {t('landing.details.streak.label')}
                  </span>
                </div>
                <div className="wk" aria-hidden="true">
                  {WEEK_DOTS.map((day) => (
                    <i key={day} />
                  ))}
                  <i className="o td" />
                </div>
              </div>
            </div>
            <h3>{t('landing.details.streak.title')}</h3>
            <p>{t('landing.details.streak.text')}</p>
          </div>

          <div className="bx rv" data-live="">
            <div className="art">
              <div className="lv8" aria-hidden="true">
                {LEVELS.map(({ level }) => (
                  <span key={level} className={level <= 3 ? 'on' : undefined}>
                    {level}
                  </span>
                ))}
              </div>
            </div>
            <h3>{t('landing.details.levels.title')}</h3>
            <p>{t('landing.details.levels.text')}</p>
          </div>

          <div className="bx rv" data-live="">
            <div className="art">
              <div className="sync" aria-hidden="true">
                <div className="bn">
                  <span className="ico n">
                    <Icon name="wifioff" />
                  </span>
                  <div>
                    <b>{t('landing.details.sync.offline')}</b>
                    {t('landing.details.sync.offlineText')}
                  </div>
                </div>
                <div className="bn">
                  <span className="ico">
                    <Icon name="check" />
                  </span>
                  <div>
                    <b>{t('landing.details.sync.sent')}</b>
                    {t('landing.details.sync.sentText')}
                  </div>
                </div>
              </div>
            </div>
            <h3>{t('landing.details.sync.title')}</h3>
            <p>{t('landing.details.sync.text')}</p>
          </div>

          <div className="bx w2 rv" data-live="">
            <div className="art">
              <div className="ban" aria-hidden="true">
                {NOTICES.map((notice) => (
                  <div key={notice.id} className="bn">
                    <Pip mood={notice.mood} />
                    <div>
                      <b>{t(`landing.details.notices.${notice.id}.title`)}</b>
                      {t(`landing.details.notices.${notice.id}.text`)}
                    </div>
                    <small>{t(`landing.details.notices.${notice.when}`)}</small>
                  </div>
                ))}
              </div>
            </div>
            <h3>{t('landing.details.notices.title')}</h3>
            <p>{t('landing.details.notices.text')}</p>
          </div>

          <div className="bx rv" data-live="">
            <div className="art">
              <div className="pen" aria-hidden="true">
                <div className="inp">
                  <span>
                    <span className="ty">{t('landing.details.typed.move')}</span>
                    <span className="caret" />
                  </span>
                  <i>
                    <Icon name="arrow" />
                  </i>
                </div>
                <p>{t('landing.details.typed.reader')}</p>
              </div>
            </div>
            <h3>{t('landing.details.typed.title')}</h3>
            <p>{t('landing.details.typed.text')}</p>
          </div>

          <div className="bx t2 rv">
            <div className="art">
              <div className="devs" aria-hidden="true">
                {DEVICES.map((device) => (
                  <i key={device.id} className={device.id}>
                    <b className="h" />
                    {device.bars.map((bar) => (
                      <b key={bar} />
                    ))}
                  </i>
                ))}
              </div>
            </div>
            <h3>{t('landing.details.devices.title')}</h3>
            <p>{t('landing.details.devices.text')}</p>
          </div>
        </div>
      </div>
    </section>
  )
}
