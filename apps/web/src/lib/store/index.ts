import type { Celebration, EventKind, EventPayload, GameDoc, OpeningList, Rng, Snapshot, TrailView } from '@pawnly/core'
import { useSyncExternalStore } from 'react'
import { CONTENT_KEYS, contentCache } from '../content'
import { openOwnerDb } from './db'
import { type AppendResult, ProgressStore, type StoreStatus } from './store'

export { useLesson, useOpening, useOpenings, useRoadmap, useTrail } from '../content'
export { dbName, deleteOwnerDb, MemoryOwnerDb, type OwnerDb, openOwnerDb, type StoredEvent, type SyncApply } from './db'
export { type AppendResult, type ContentSource, ProgressStore, type StoreDeps, type StoreStatus } from './store'

/** Aleatoriedade do navegador. `getRandomValues` funciona fora de contexto seguro, ao contrário de `randomUUID`. */
export const cryptoRng: Rng = () => {
  const buffer = new Uint32Array(1)
  crypto.getRandomValues(buffer)
  return (buffer[0] as number) / 4294967296
}

export function deviceTz(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

/** O store do app. Os testes trocam o relógio com `vi.setSystemTime`. */
export const store = new ProgressStore({
  clock: () => new Date(),
  tz: deviceTz,
  random: cryptoRng,
  openDb: openOwnerDb,
  content: {
    trail: () => contentCache.peek<TrailView>(CONTENT_KEYS.trail),
    openings: () => contentCache.peek<OpeningList>(CONTENT_KEYS.openings),
    subscribe: contentCache.subscribe,
  },
})

/**
 * Registra uma atividade no aparelho e devolve o snapshot de depois, o de
 * antes e o que comemorar. Só resolve depois do commit no IndexedDB (N2).
 */
export function appendEvent<K extends EventKind>(kind: K, payload: EventPayload<K>): Promise<AppendResult> {
  return store.appendEvent(kind, payload)
}

/** O progresso pronto para a tela. Muda a cada evento, a cada sync e quando "hoje" vira. */
export function useSnapshot(): Snapshot {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot)
}

export function useStoreStatus(): StoreStatus {
  return useSyncExternalStore(store.subscribe, store.getStatus, store.getStatus)
}

/** A comemoração esperando para ser mostrada, ou `null`. */
export function useCelebration(): Celebration | null {
  return useSyncExternalStore(store.subscribe, store.getCelebration, store.getCelebration)
}

/** Documentos do dono atual: `kv.get(key)` e `kv.set(key, value)`. O lote de quebra-cabeças do S3 fica aqui. */
export const kv = store.kv

/** A partida contra o computador do dono atual. */
export const gameDoc: { load(): Promise<GameDoc | null>; save(doc: GameDoc): Promise<void> } = store.gameDoc
