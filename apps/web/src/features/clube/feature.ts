import { defineFeature } from '../../app/feature'
import { Caderno } from './Caderno'
import { ClubeCard, DailyCard } from './HomeCards'
import { Lance } from './Lance'
import { Revisao } from './Revisao'

export default defineFeature({
  id: 'clube',
  routes: [
    { path: '/app/lance', Component: Lance, immersive: true },
    { path: '/app/revisao', Component: Revisao, immersive: true },
    { path: '/app/caderno', Component: Caderno },
  ],
  homeCard: [
    { order: 25, Component: DailyCard },
    { order: 45, Component: ClubeCard },
  ],
})
