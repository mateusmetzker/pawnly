import './landing.css'
import type { ReactNode } from 'react'
import { t } from '../../lib/i18n'
import { Icon, Tag } from '../../ui'
import { PageLinks, SiteFooter, SiteNav, useTitle } from './chrome'

/**
 * Página de texto do site (privacidade, licenças): a mesma navegação e o mesmo rodapé da
 * apresentação, com o conteúdo numa coluna de leitura feita de cartões de vidro.
 */

export interface DocPageProps {
  title: string
  tag: string
  lead: string
  children: ReactNode
}

export function DocPage({ title, tag, lead, children }: DocPageProps) {
  useTitle(t('landing.docTitle', { title }))
  return (
    <PageLinks>
      <div className="lp">
        <SiteNav />
        <main className="wrap doc">
          <header className="dochead">
            <Tag>{tag}</Tag>
            <h1>{title}</h1>
            <p className="lead">{lead}</p>
          </header>
          {children}
        </main>
        <SiteFooter />
      </div>
    </PageLinks>
  )
}

/** Um bloco da página: cartão de vidro com título. */
export function DocSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card">
      <h2>{title}</h2>
      {children}
    </section>
  )
}

/** Lista de termos: cada item de `base` tem `.title` e `.text` no arquivo de tradução. */
export function DocTerms({ base, ids }: { base: string; ids: readonly string[] }) {
  return (
    <dl>
      {ids.map((id) => (
        <div key={id}>
          <dt>{t(`${base}.${id}.title`)}</dt>
          <dd>{t(`${base}.${id}.text`)}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Lista de frases com o check Volt: cada item de `base` é uma frase no arquivo de tradução. */
export function DocChecks({ base, ids }: { base: string; ids: readonly string[] }) {
  return (
    <ul className="doclist">
      {ids.map((id) => (
        <li key={id}>
          <span className="ck">
            <Icon name="check" />
          </span>
          {t(`${base}.${id}`)}
        </li>
      ))}
    </ul>
  )
}
