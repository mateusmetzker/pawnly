import type { ReactNode } from 'react'
import { t } from '../../lib/i18n'
import { Button, Icon, type IconName, Pill, PipSay } from '../../ui'
import { DocChecks, DocPage } from '../landing/DocPage'
import { ENGINE_LICENSE_PATH, EXTERNAL_LINKS } from './links'

/**
 * A página de licenças (OSS-01): o Pawnly (MIT) e cada peça de terceiro que vem junto, com a
 * licença e o caminho até o código-fonte. O motor Stockfish é GPL-3.0 e a página dá o link do
 * código dele, como a licença pede.
 */

interface OutLink {
  /** A chave i18n do rótulo (`licencas.source`, `licencas.text`...). */
  label: string
  href: string
  icon: IconName
}

/** O endereço sem o protocolo, para ler na tela. */
function shown(href: string): string {
  return href.replace(/^https?:\/\//, '').replace(/\/$/, '')
}

function isExternal(href: string): boolean {
  return /^https?:\/\//.test(href)
}

interface ComponentCardProps {
  /** O nome nas chaves `licencas.<id>.*` e no `id` do bloco. */
  id: string
  links?: readonly OutLink[]
  children?: ReactNode
}

function ComponentCard({ id, links = [], children }: ComponentCardProps) {
  return (
    <section className="card" id={id}>
      <div className="row sp dochd">
        <h2>{t(`licencas.${id}.title`)}</h2>
        <Pill volt icon="scale">
          {t(`licencas.${id}.license`)}
        </Pill>
      </div>
      {children}
      {links.length > 0 ? (
        <ul className="docout">
          {links.map((link) => (
            <li key={link.href}>
              <a
                className="pbtn gh"
                href={link.href}
                target={isExternal(link.href) ? '_blank' : undefined}
                rel={isExternal(link.href) ? 'noopener noreferrer' : undefined}
              >
                <Icon name={link.icon} />
                <span>
                  {t(link.label)}
                  <small>{shown(link.href)}</small>
                </span>
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}

const LIBRARIES = ['react', 'router', 'chess', 'zod', 'idb', 'workbox'] as const

export function Licencas() {
  return (
    <DocPage title={t('licencas.title')} tag={t('licencas.tag')} lead={t('licencas.lead')}>
      <PipSay mood="feliz">{t('licencas.pip.summary')}</PipSay>

      <ComponentCard id="pawnly">
        <p>{t('licencas.pawnly.text')}</p>
        <p className="docmeta">{t('licencas.pawnly.copyright')}</p>
      </ComponentCard>

      <ComponentCard
        id="stockfish"
        links={[
          { label: 'licencas.source', href: EXTERNAL_LINKS.stockfishSource, icon: 'code' },
          { label: 'licencas.sourceBuild', href: EXTERNAL_LINKS.stockfishBuild, icon: 'code' },
          { label: 'licencas.text', href: ENGINE_LICENSE_PATH, icon: 'scale' },
          { label: 'licencas.text', href: EXTERNAL_LINKS.gpl, icon: 'scale' },
        ]}
      >
        <p className="docuse">{t('licencas.stockfish.use')}</p>
        <p>{t('licencas.stockfish.text')}</p>
        <p>{t('licencas.stockfish.rights')}</p>
      </ComponentCard>

      <ComponentCard
        id="lichess"
        links={[
          { label: 'licencas.sourceData', href: EXTERNAL_LINKS.lichessPuzzles, icon: 'download' },
          { label: 'licencas.text', href: EXTERNAL_LINKS.cc0, icon: 'scale' },
        ]}
      >
        <p className="docuse">{t('licencas.lichess.use')}</p>
        <p>{t('licencas.lichess.text')}</p>
      </ComponentCard>

      <ComponentCard
        id="fontes"
        links={[
          { label: 'licencas.source', href: EXTERNAL_LINKS.bricolageSource, icon: 'code' },
          { label: 'licencas.source', href: EXTERNAL_LINKS.figtreeSource, icon: 'code' },
          { label: 'licencas.text', href: EXTERNAL_LINKS.ofl, icon: 'scale' },
        ]}
      >
        <p className="docuse">{t('licencas.fontes.use')}</p>
        <p>{t('licencas.fontes.text')}</p>
        <p className="docmeta">{t('licencas.fontes.copyright')}</p>
      </ComponentCard>

      <section className="card" id="bibliotecas">
        <h2>{t('licencas.libraries.title')}</h2>
        <p>{t('licencas.libraries.text')}</p>
        <DocChecks base="licencas.libraries.items" ids={LIBRARIES} />
        <p className="docmeta">{t('licencas.libraries.more')}</p>
      </section>

      <div className="doclinks">
        <Button variant="ghost" fit icon="shield" to="/privacidade">
          {t('licencas.links.privacy')}
        </Button>
        <Button fit arrow to="/app">
          {t('licencas.links.app')}
        </Button>
      </div>
    </DocPage>
  )
}
