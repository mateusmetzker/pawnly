import { defineFeature } from '../../app/feature'
import { Ajustes } from './Ajustes'

export default defineFeature({
  id: 'ajustes',
  routes: [{ path: '/app/ajustes', Component: Ajustes }],
})
