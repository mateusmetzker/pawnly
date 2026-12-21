import { useSyncExternalStore } from 'react'

function subscribe(notify: () => void): () => void {
  window.addEventListener('online', notify)
  window.addEventListener('offline', notify)
  return () => {
    window.removeEventListener('online', notify)
    window.removeEventListener('offline', notify)
  }
}

function isOnline(): boolean {
  // Navegador que não informa conta como online: nada é desligado por engano.
  return typeof navigator === 'undefined' || navigator.onLine !== false
}

/** `true` com rede. Segue `navigator.onLine` e os eventos `online` e `offline` (PWA-04). */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, isOnline, () => true)
}
