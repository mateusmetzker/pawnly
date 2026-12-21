import './landing.css'
import { useRef } from 'react'
import { t } from '../../lib/i18n'
import { PageLinks, SiteFooter, SiteNav, useTitle } from './chrome'
import { EmptyStates, Faq, Final, How, Themes } from './closing'
import { Desktop } from './desktop'
import { Details } from './details'
import { usePageEffects } from './effects'
import { Rich } from './Rich'
import { InstallStep, OpeningStep, PlayStep, ProgressStep, PuzzleStep, TrailStep } from './screens'
import { Hero, LessonSection, Marquee, Mascot, Overview } from './sections'

/**
 * A página de apresentação (`/`): a página do protótipo aprovado, com as telas de exemplo feitas
 * dos componentes do kit e as demonstrações jogando pelas regras do core (DA-12).
 */
export function Landing() {
  const root = useRef<HTMLDivElement>(null)
  usePageEffects(root)
  useTitle(t('landing.title'))

  return (
    <PageLinks>
      <div className="lp" ref={root}>
        <div className="sprog" aria-hidden="true">
          <i />
        </div>
        <div className="strip">
          <Rich text={t('landing.strip.text')} />
          <span className="x"> {t('landing.strip.extra')}</span>
        </div>
        <SiteNav sections />
        <main>
          <Hero />
          <Marquee />
          <LessonSection />
          <Overview />
          <Mascot />
          <TrailStep />
          <PuzzleStep />
          <OpeningStep />
          <PlayStep />
          <ProgressStep />
          <InstallStep />
          <Details />
          <Desktop />
          <EmptyStates />
          <How />
          <Themes />
          <Faq />
          <Final />
        </main>
        <SiteFooter sections />
      </div>
    </PageLinks>
  )
}
