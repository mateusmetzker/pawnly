import { defineFeature } from '../../app/feature'
import { Inicio } from './Inicio'

export default defineFeature({
  id: 'inicio',
  routes: [{ path: '/app', Component: Inicio }],
  nav: { labelKey: 'inicio.nav', icon: 'home', order: 10, tab: 'inicio' },
})
