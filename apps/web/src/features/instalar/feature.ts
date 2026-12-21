import { defineFeature } from '../../app/feature'
import { Instalar } from './Instalar'

export default defineFeature({
  id: 'instalar',
  routes: [{ path: '/app/instalar', Component: Instalar }],
  settingsLinks: [{ labelKey: 'instalar.link', to: '/app/instalar', icon: 'download', order: 70 }],
})
