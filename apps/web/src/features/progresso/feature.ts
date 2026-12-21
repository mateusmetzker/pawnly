import { defineFeature } from '../../app/feature'
import { Progresso } from './Progresso'

export default defineFeature({
  id: 'progresso',
  routes: [{ path: '/app/progresso', Component: Progresso }],
  nav: { labelKey: 'progresso.nav', icon: 'chart', order: 60, tab: 'progresso' },
})
