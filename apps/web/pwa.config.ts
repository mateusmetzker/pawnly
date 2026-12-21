import type { ManifestOptions, VitePWAOptions } from 'vite-plugin-pwa'
import texts from './src/features/instalar/i18n/pt-BR.json' with { type: 'json' }

/** O chão dos tokens (`--bg` do tema claro), o mesmo do `theme-color` de `index.html`. */
const FLOOR = '#fafaf9'

/**
 * O manifesto do app instalável (PWA-01). Os ícones são a marca do Pawnly (`src/ui/Mark.tsx`, o
 * peão Volt no quadrado Ink) em PNG, em `public/icons/`: nenhuma imagem vem de fora.
 */
export const manifest: Partial<ManifestOptions> = {
  name: 'Pawnly',
  short_name: 'Pawnly',
  description: texts.instalar.manifest.description,
  lang: 'pt-BR',
  id: '/app',
  start_url: '/app',
  scope: '/',
  display: 'standalone',
  background_color: FLOOR,
  theme_color: FLOOR,
  icons: [
    { src: '/icons/pawnly-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icons/pawnly-512.png', sizes: '512x512', type: 'image/png' },
    { src: '/icons/pawnly-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}

/**
 * Opções do `vite-plugin-pwa`, importadas pelo `vite.config.ts`.
 *
 * O service worker é o nosso (`src/sw.ts`, estratégia `injectManifest`). O plugin não registra
 * nada: quem registra é `src/lib/pwa`, e a versão nova só assume quando a pessoa pede (PWA-05).
 */
const pwa: Partial<VitePWAOptions> = {
  strategies: 'injectManifest',
  srcDir: 'src',
  filename: 'sw.ts',
  injectRegister: false,
  manifest,
  injectManifest: {
    rollupFormat: 'iife',
    // O pré-cache de T-11: o build, as fontes e o motor em `/engine/`. Os ícones e o manifesto o plugin já inclui.
    globPatterns: ['**/*.{html,js,css,ttf,wasm,txt}'],
    // O motor em WASM tem 1,8 MB; o padrão do workbox deixaria de fora arquivo acima de 2 MiB.
    maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
  },
}

export default pwa
