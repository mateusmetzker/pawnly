/**
 * PWA: instalar, funcionar offline e atualizar sem interromper (PWA-01..05).
 *
 * O manifesto e o build do service worker estão em `pwa.config.ts`; o service worker, em
 * `src/sw.ts`. O que o resto do app usa daqui:
 *
 * - `startPwa()`: chamado uma vez no boot (`main.tsx`), antes de o React montar, para não perder
 *   o `beforeinstallprompt`;
 * - `<UpdatePrompt />`: a casca desenha este componente em toda tela do app;
 * - `detectPlatform` e `useInstallPrompt`: a tela "Instalar app".
 */
import { listenForInstallPrompt } from './install'
import { registerServiceWorker } from './update'

export { type InstallPrompt, useInstallPrompt } from './install'
export { detectPlatform, PLATFORMS, type Platform } from './platform'
export { UpdatePrompt } from './UpdatePrompt'

let started = false

export function startPwa(): void {
  if (started || typeof window === 'undefined') return
  started = true
  listenForInstallPrompt()
  // Só no build: no modo de desenvolvimento não há `sw.js`, e um service worker guardaria o código antigo.
  if (import.meta.env.PROD && 'serviceWorker' in navigator) registerServiceWorker()
}
