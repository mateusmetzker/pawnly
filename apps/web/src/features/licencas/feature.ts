import { defineFeature } from '../../app/feature'
import { Licencas } from './Licencas'

export default defineFeature({
  id: 'licencas',
  routes: [{ path: '/licencas', Component: Licencas }],
  settingsLinks: [{ labelKey: 'licencas.nav', to: '/licencas', icon: 'scale', order: 90 }],
})
