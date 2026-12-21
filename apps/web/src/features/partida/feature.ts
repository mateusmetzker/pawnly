import { defineFeature } from '../../app/feature'
import { PlayCard } from './HomeCard'
import { Partida } from './Partida'

export default defineFeature({
  id: 'partida',
  routes: [{ path: '/app/jogar', Component: Partida }],
  nav: { labelKey: 'partida.nav', icon: 'knight', order: 50, tab: 'treinar', group: 'treinar' },
  homeCard: { order: 50, Component: PlayCard },
})
