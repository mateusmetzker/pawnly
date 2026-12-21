import { useSyncExternalStore } from 'react'

/** O evento que o navegador dispara quando aceita instalar o app (hoje, os da família Chromium). */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<unknown>
}

let pending: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()

function set(event: BeforeInstallPromptEvent | null): void {
  pending = event
  for (const listener of [...listeners]) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * Guarda o `beforeinstallprompt`. Roda no boot, antes do React: o navegador dispara o evento cedo
 * e uma vez só, bem antes de a pessoa chegar à tela "Instalar app".
 */
export function listenForInstallPrompt(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Sem o convite do próprio navegador por cima da tela: quem oferece é o botão "Instalar".
    event.preventDefault()
    set(event as BeforeInstallPromptEvent)
  })
  window.addEventListener('appinstalled', () => set(null))
}

export interface InstallPrompt {
  /** O navegador aceita instalar agora: a tela mostra o botão "Instalar". */
  canInstall: boolean
  /** Abre o pedido de instalação do navegador. Cada evento guardado serve uma vez. */
  install(): Promise<void>
}

async function install(): Promise<void> {
  const event = pending
  if (event === null) return
  set(null)
  await event.prompt()
}

/** O pedido de instalação guardado no boot (PWA-02). */
export function useInstallPrompt(): InstallPrompt {
  const canInstall = useSyncExternalStore(
    subscribe,
    () => pending !== null,
    () => false,
  )
  return { canInstall, install }
}
