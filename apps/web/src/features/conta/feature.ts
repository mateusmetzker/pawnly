import { defineFeature } from '../../app/feature'
import { Conta } from './Conta'
import { CriarConta } from './CriarConta'
import { Entrar } from './Entrar'
import { Retorno } from './Retorno'

export default defineFeature({
  id: 'conta',
  routes: [
    { path: '/app/entrar', Component: Entrar },
    { path: '/app/criar-conta', Component: CriarConta },
    { path: '/app/conta', Component: Conta },
    { path: '/app/conta/retorno', Component: Retorno },
  ],
  settingsLinks: [{ labelKey: 'conta.ajustes', to: '/app/conta', icon: 'user', order: 10 }],
})
