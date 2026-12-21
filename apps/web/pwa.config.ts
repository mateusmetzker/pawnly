import type { VitePWAOptions } from 'vite-plugin-pwa'

/**
 * Opções do `vite-plugin-pwa`, importadas pelo `vite.config.ts`.
 *
 * S1: desligado. O S7 é dono deste arquivo e troca por manifesto,
 * `injectManifest` com `src/sw.ts` e registro por pedido (PWA-01..05).
 */
const pwa: Partial<VitePWAOptions> = {
  disable: true,
}

export default pwa
