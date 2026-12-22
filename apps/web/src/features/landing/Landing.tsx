import './landing.css'
import { useRef } from 'react'
import { t } from '../../lib/i18n'
import { PageLinks, SiteFooter, SiteNav, useTitle } from './chrome'
import { Faq, Final, How } from './closing'
import { AulaSection, CodigoSection, ColegasSection, Hero, LanceSection } from './clube'
import { Desktop } from './desktop'
import { usePageEffects } from './effects'
import { Screens } from './screens'
import { LessonSection, Mascot, OpeningsSection } from './sections'

/**
 * A página de apresentação (`/`): a página do protótipo, com as telas de exemplo feitas
 * dos componentes do kit e as demonstrações jogando pelas regras do core (DA-12).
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
          <LessonSection />
          <AulaSection />
          <OpeningsSection />
          <Screens />
          <LanceSection />
          <Desktop />
          <ColegasSection />
          <Mascot />
          <How />
          <Faq />
          <CodigoSection />
          <Final />
        </main>
        <SiteFooter sections />
      </div>
    </PageLinks>
  )
}
