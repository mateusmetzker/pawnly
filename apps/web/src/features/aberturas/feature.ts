import { defineFeature } from '../../app/feature'
import { Aberturas } from './Aberturas'
import { OpeningHomeCard } from './HomeCard'
import { OPENINGS_PATH } from './paths'
import { Treino } from './Treino'

export default defineFeature({
  id: 'aberturas',
  routes: [
    { path: OPENINGS_PATH, Component: Aberturas },
    { path: `${OPENINGS_PATH}/:id`, Component: Treino },
  ],
  nav: { labelKey: 'aberturas.nav', icon: 'book', order: 40, tab: 'treinar', group: 'treinar' },
  homeCard: { order: 40, Component: OpeningHomeCard },
})
