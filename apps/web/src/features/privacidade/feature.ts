import { defineFeature } from '../../app/feature'
import { Privacidade } from './Privacidade'

export default defineFeature({
  id: 'privacidade',
  routes: [{ path: '/privacidade', Component: Privacidade }],
  settingsLinks: [{ labelKey: 'privacidade.nav', to: '/privacidade', icon: 'shield', order: 80 }],
})
