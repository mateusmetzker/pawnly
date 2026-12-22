import './landing.css'
import { useRef } from 'react'
import { t } from '../../lib/i18n'
import { PageLinks, SiteFooter, SiteNav, useTitle } from './chrome'
import { usePageEffects } from './effects'
import { Hero } from './hero'
import { Demo, Exists, Help, Join, License, Review, Roadmap, Run, What } from './sections'

/**
 * A página de apresentação (`/`): o convite para o clube. Mostra o que é o Pawnly, deixa jogar
 * na própria página e diz a quem programa, joga ou traduz por onde começar.
 */
export function Landing() {
  const root = useRef<HTMLDivElement>(null)
  usePageEffects(root)
  useTitle(t('landing.title'))

  return (
    <PageLinks>
      <div className="lp" ref={root}>
        <SiteNav sections />
        <main>
          <Hero />
          <What />
          <Demo />
          <Exists />
          <Help />
          <Review />
          <Run />
          <Roadmap />
          <License />
          <Join />
        </main>
        <SiteFooter sections />
      </div>
    </PageLinks>
  )
}
