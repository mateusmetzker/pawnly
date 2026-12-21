import { defineFeature } from '../../app/feature'
import { Landing } from './Landing'

export default defineFeature({
  id: 'landing',
  routes: [{ path: '/', Component: Landing }],
})
