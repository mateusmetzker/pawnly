import { defineFeature } from '../../app/feature'
import { Treinar } from './Treinar'

export default defineFeature({
  id: 'treinar',
  routes: [{ path: '/app/treinar', Component: Treinar }],
  // O hub só vira aba quando alguma feature entra no grupo `treinar` (quebra-cabeças, aberturas, jogar).
  nav: { labelKey: 'treinar.nav', icon: 'target', order: 25, tab: 'treinar', hubOf: 'treinar' },
})
