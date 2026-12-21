import { defineFeature } from '../../app/feature'
import { PuzzleCard } from './HomeCard'
import { QuebraCabecas } from './QuebraCabecas'

export default defineFeature({
  id: 'quebra-cabecas',
  routes: [{ path: '/app/quebra-cabecas', Component: QuebraCabecas }],
  nav: { labelKey: 'quebra-cabecas.nav', icon: 'puzzle', order: 30, tab: 'treinar', group: 'treinar' },
  homeCard: { order: 30, Component: PuzzleCard },
})
