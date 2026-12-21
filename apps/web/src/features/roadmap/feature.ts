import { defineFeature } from '../../app/feature'
import { RoadmapCard } from './HomeCard'
import { Roadmap } from './Roadmap'

export default defineFeature({
  id: 'roadmap',
  routes: [{ path: '/app/roadmap', Component: Roadmap }],
  homeCard: { order: 28, Component: RoadmapCard },
})
