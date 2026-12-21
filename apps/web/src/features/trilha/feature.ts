import { defineFeature } from '../../app/feature'
import { ContinueLessonCard, TrailSummaryCard } from './HomeCards'
import { Licao } from './Licao'
import { Trilha } from './Trilha'

export default defineFeature({
  id: 'trilha',
  routes: [
    { path: '/app/trilha', Component: Trilha },
    { path: '/app/licao/:id', Component: Licao, immersive: true },
  ],
  nav: { labelKey: 'trilha.nav', icon: 'trail', order: 20, tab: 'trilha' },
  homeCard: [
    { order: 20, Component: ContinueLessonCard },
    { order: 90, Component: TrailSummaryCard },
  ],
})
