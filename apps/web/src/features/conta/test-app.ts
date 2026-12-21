import { waitFor } from '@testing-library/react'
import { currentOwner, reloadSession, SESSION_KEY } from '../../lib/session'
import type { store as appStore } from '../../lib/store'
import { syncEngine } from '../../lib/sync'
import { type FakeBackend, type FakeUser, installFakeBackend } from '../../lib/sync/test-backend'
import { type AppHarness, installFakeApi, renderApp } from '../../test/harness'
import { forgetProviders } from './parts'

/**
 * Apoio dos testes de conta, sync e progresso (não é teste): sobe o app de
 * `test/harness` com o servidor de contas de mentira na frente e o motor de
 * sync ligado, como o boot faz. Desligue o motor no `afterEach` com
 * `stopAccountApp()`.
 */

export interface AccountApp extends AppHarness {
  backend: FakeBackend
}

export interface AccountAppOptions {
  /** Prepara o servidor antes de o app subir: contas e eventos que já existem. */
  server?: (backend: FakeBackend) => void
  /** A conta que já está aberta neste aparelho quando o app sobe. */
  signedInAs?: (backend: FakeBackend) => FakeUser
  /** Progresso feito como convidado neste aparelho. */
  guestSeed?: (store: typeof appStore) => Promise<void>
  /** Progresso feito com a conta e ainda não enviado. */
  seed?: (store: typeof appStore) => Promise<void>
}

export async function renderAccountApp(path: string, options: AccountAppOptions = {}): Promise<AccountApp> {
  const api = installFakeApi()
  const backend = installFakeBackend()
  options.server?.(backend)
  const user = options.signedInAs?.(backend)
  if (user) localStorage.setItem(SESSION_KEY, JSON.stringify(backend.openSession(user)))
  forgetProviders()
  reloadSession()
  const app = await renderApp(path, {
    api,
    seed: async (store) => {
      await options.guestSeed?.(store)
      await store.open(currentOwner())
      await options.seed?.(store)
    },
  })
  syncEngine.start()
  return { ...app, backend }
}

export function stopAccountApp(): void {
  syncEngine.stop()
  // Um teste que ficou sem rede não deixa o próximo offline.
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true })
}

/** Espera o motor de sync terminar de conversar com o servidor. */
export async function syncSettled(): Promise<void> {
  await waitFor(() => expect(['idle', 'disabled', 'offline', 'error']).toContain(syncEngine.status), { timeout: 5000 })
}

/** O navegador fica sem rede: os pedidos falham e a página recebe o evento `offline`. */
export function goOffline(backend: FakeBackend): void {
  backend.offline = true
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })
  window.dispatchEvent(new Event('offline'))
}

export function goOnline(backend: FakeBackend): void {
  backend.offline = false
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true })
  window.dispatchEvent(new Event('online'))
}
