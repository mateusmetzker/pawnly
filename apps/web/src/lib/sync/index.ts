import { useSyncExternalStore } from 'react'
import { ApiError, callApi, ROUTES } from '../api'
import { currentOwner, ensureStoreOwner, getSession, subscribeSession } from '../session'
import { deviceTz, store } from '../store'
import { RemoteSync, type SyncFailure, type SyncStatus } from './engine'

/**
 * Motor de sync do app (PRG-05, PRG-06): com conta, envia os eventos
 * pendentes e troca o estado base pelo que o servidor recalculou. A regra
 * está em `engine.ts`; aqui ele é ligado ao store, à sessão e à api.
 *
 * O boot (`main.tsx`) chama `syncEngine.start()`; o store não importa esta pasta.
 */

export {
  APPEND_DELAY_MS,
  RETRY_DELAYS_MS,
  RemoteSync,
  SYNC_BATCH,
  type SyncDeps,
  type SyncEngine,
  type SyncFailure,
  type SyncStatus,
  type SyncStore,
} from './engine'

function classify(error: unknown): SyncFailure {
  if (!(error instanceof ApiError)) return 'other'
  if (error.code === 'network') return 'network'
  // O nginx responde 503 `unavailable` quando a api (ou a rede até ela) está fora do ar.
  if (error.code === 'unavailable') return 'network'
  return error.status === 401 ? 'unauthorized' : 'other'
}

export const syncEngine: RemoteSync = new RemoteSync({
  store,
  signedIn: () => getSession().status === 'signedIn',
  owner: currentOwner,
  ensureOwner: ensureStoreOwner,
  subscribeSession,
  send: (body) => callApi(ROUTES.sync, { body }),
  putGame: (doc) => callApi(ROUTES.meGamePut, { body: doc }),
  getGame: () => callApi(ROUTES.meGameGet),
  classify,
  tz: deviceTz,
})

/** O estado do sync para a tela (cabeçalho do progresso, tela da conta). */
export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    (listener) => syncEngine.subscribe(listener),
    () => syncEngine.status,
    () => syncEngine.status,
  )
}
