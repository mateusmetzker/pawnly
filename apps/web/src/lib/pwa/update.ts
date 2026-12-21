import { useSyncExternalStore } from 'react'
import { Workbox } from 'workbox-window'
import { isOfflineContent } from './cache-rules'

/** O que este módulo usa do `Workbox` (workbox-window). Os testes entregam um falso. */
export interface ServiceWorkerHandle {
  addEventListener(type: 'waiting' | 'controlling', listener: () => void): void
  /** Manda a versão que está esperando assumir. Sem versão esperando, não faz nada. */
  messageSkipWaiting(): void
}

let ready = false
let apply: () => void = () => {}
const listeners = new Set<() => void>()

function setReady(value: boolean): void {
  ready = value
  for (const listener of [...listeners]) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * Liga o aviso de versão nova ao service worker (PWA-05). A versão nova fica esperando até a
 * pessoa pedir; a página só recarrega depois do clique em "Atualizar", nunca sozinha. A partida
 * em andamento já está salva (PLY-08) e volta depois da recarga.
 */
export function watchUpdates(handle: ServiceWorkerHandle, reload: () => void = () => window.location.reload()): void {
  let asked = false
  // Outra aba fez a troca: o service worker novo já assumiu e aqui só falta recarregar.
  let swappedElsewhere = false
  setReady(false)

  handle.addEventListener('waiting', () => setReady(true))
  handle.addEventListener('controlling', () => {
    if (asked) reload()
    else if (ready) swappedElsewhere = true
  })
  apply = () => {
    if (swappedElsewhere) {
      reload()
      return
    }
    asked = true
    handle.messageSkipWaiting()
  }
}

export interface AppUpdate {
  /** Há uma versão nova baixada, esperando a pessoa pedir. */
  ready: boolean
  /** Troca para a versão nova e recarrega a página. */
  apply(): void
}

export function useAppUpdate(): AppUpdate {
  const isReady = useSyncExternalStore(
    subscribe,
    () => ready,
    () => false,
  )
  return { ready: isReady, apply: () => apply() }
}

/**
 * O conteúdo que a página baixou antes de o service worker assumir (a primeira visita) não passou
 * por ele. Pede que ele busque e guarde essas URLs, para a lição aberta na primeira visita também
 * abrir sem rede (PWA-03). Quem atende é o roteador do workbox, pela mensagem `CACHE_URLS`.
 */
function cacheContentLoadedBeforeControl(): void {
  if (typeof PerformanceObserver === 'undefined') return
  new PerformanceObserver((list) => {
    const missed = (list.getEntries() as PerformanceResourceTiming[])
      // `workerStart` é 0 quando o pedido não passou por um service worker.
      .filter((entry) => entry.workerStart === 0 && isOfflineContent('GET', new URL(entry.name).pathname))
      .map((entry) => entry.name)
    if (missed.length === 0) return
    void navigator.serviceWorker.ready.then((registration) => {
      registration.active?.postMessage({ type: 'CACHE_URLS', payload: { urlsToCache: missed } })
    })
  }).observe({ type: 'resource', buffered: true })
}

/** Registra o service worker (`src/sw.ts`) depois de a página carregar e acompanha as versões novas. */
export function registerServiceWorker(): void {
  const workbox = new Workbox('/sw.js', { scope: '/' })
  watchUpdates(workbox)
  cacheContentLoadedBeforeControl()
  // Sem service worker (registro recusado, sem rede na primeira visita) o app segue funcionando online.
  workbox.register().catch(() => {})
  // O navegador só procura versão nova ao navegar; um app que fica aberto procura ao voltar à tela.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') workbox.update().catch(() => {})
  })
}
