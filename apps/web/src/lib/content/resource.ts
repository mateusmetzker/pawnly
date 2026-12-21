import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react'
import { ApiError } from '../api'

/**
 * Cache em memória de dados carregados da api, com os três estados que a tela
 * mostra (UI-08): carregando, erro com "Tentar de novo" e pronto. O estado tem
 * a forma que `<LoadState state onRetry>` do kit espera.
 */

export type LoadStatus = 'loading' | 'error' | 'ready'

export interface Loaded<T> {
  state: LoadStatus
  data: T | undefined
  error: ApiError | undefined
  /** Carrega de novo. É o `onRetry` do `LoadState`. */
  retry: () => void
}

interface Entry {
  status: 'idle' | LoadStatus
  data: unknown
  error: ApiError | undefined
  promise: Promise<void> | undefined
}

export interface ResourceCache {
  /** Lê o que há no cache, sem carregar. */
  peek<T>(key: string): T | undefined
  /** Carrega se ainda não carregou (ou se falhou e `force`). Resolve quando termina, com erro ou não. */
  load<T>(key: string, loader: () => Promise<T>, force?: boolean): Promise<void>
  /** Põe um valor pronto no cache. */
  set<T>(key: string, data: T): void
  subscribe(listener: () => void): () => void
  /** Uma referência estável por chave, que troca quando o estado muda. */
  snapshot(key: string): Entry
  clear(): void
}

const IDLE: Entry = { status: 'idle', data: undefined, error: undefined, promise: undefined }

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  return new ApiError(0, 'internal', error instanceof Error ? error.message : String(error))
}

export function createResourceCache(): ResourceCache {
  const entries = new Map<string, Entry>()
  const listeners = new Set<() => void>()
  const notify = () => {
    for (const listener of [...listeners]) listener()
  }
  const put = (key: string, entry: Entry) => {
    entries.set(key, entry)
    notify()
  }

  return {
    peek<T>(key: string): T | undefined {
      const entry = entries.get(key)
      return entry?.status === 'ready' ? (entry.data as T) : undefined
    },
    load<T>(key: string, loader: () => Promise<T>, force = false): Promise<void> {
      const current = entries.get(key)
      if (current?.promise) return current.promise
      if (current?.status === 'ready' && !force) return Promise.resolve()
      if (current?.status === 'error' && !force) return Promise.resolve()
      const promise = loader().then(
        (data) => put(key, { status: 'ready', data, error: undefined, promise: undefined }),
        (error: unknown) =>
          put(key, { status: 'error', data: undefined, error: toApiError(error), promise: undefined }),
      )
      // Recarregar com dado pronto não pisca a tela: o dado antigo fica até o novo chegar.
      put(
        key,
        current?.status === 'ready'
          ? { ...current, promise }
          : { status: 'loading', data: undefined, error: undefined, promise },
      )
      return promise
    },
    set<T>(key: string, data: T): void {
      put(key, { status: 'ready', data, error: undefined, promise: undefined })
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    snapshot(key: string): Entry {
      return entries.get(key) ?? IDLE
    },
    clear(): void {
      entries.clear()
      notify()
    },
  }
}

/**
 * Lê um recurso do cache e o carrega na primeira vez. `key` nulo não carrega
 * nada (tela sem id ainda).
 */
export function useResource<T>(cache: ResourceCache, key: string | null, loader: () => Promise<T>): Loaded<T> {
  const entry = useSyncExternalStore(
    cache.subscribe,
    () => (key === null ? IDLE : cache.snapshot(key)),
    () => IDLE,
  )

  // O loader é função nova a cada render; quem decide recarregar é a chave. A ref entrega sempre o loader atual.
  const latest = useRef(loader)
  latest.current = loader

  useEffect(() => {
    if (key !== null) void cache.load(key, () => latest.current())
  }, [cache, key])

  const retry = useCallback(() => {
    if (key !== null) void cache.load(key, () => latest.current(), true)
  }, [cache, key])

  return {
    state: entry.status === 'ready' ? 'ready' : entry.status === 'error' ? 'error' : 'loading',
    data: entry.status === 'ready' ? (entry.data as T) : undefined,
    error: entry.error,
    retry,
  }
}
