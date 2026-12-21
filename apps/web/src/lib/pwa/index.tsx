/**
 * PWA: instalar, funcionar offline e atualizar sem interromper (PWA-01..05).
 *
 * S1: desligado. Não há service worker e estas funções não fazem nada. O S7 é
 * dono desta pasta, de `pwa.config.ts` e de `src/sw.ts`, e entrega o registro,
 * `detectPlatform`, `useInstallPrompt` e o aviso de versão nova. O que o resto
 * do app já usa, e que o S7 mantém:
 *
 * - `startPwa()`: chamado uma vez no boot (`main.tsx`), antes de o React
 *   montar, para não perder o `beforeinstallprompt`;
 * - `<UpdatePrompt />`: a casca desenha este componente em toda tela do app.
 */

export function startPwa(): void {}

/** Aviso de versão nova com o botão "Atualizar". S1: nunca há versão esperando. */
export function UpdatePrompt() {
  return null
}
