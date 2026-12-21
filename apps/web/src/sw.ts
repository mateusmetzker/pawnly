// Service worker do Pawnly (design T-11). O `vite-plugin-pwa` compila este arquivo para `/sw.js`
// e troca `self.__WB_MANIFEST` pela lista do build (`pwa.config.ts`).

import { CacheableResponsePlugin } from 'workbox-cacheable-response'
import { clientsClaim } from 'workbox-core'
import { createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { RangeRequestsPlugin } from 'workbox-range-requests'
import { registerRoute } from 'workbox-routing'
import { CacheFirst, StaleWhileRevalidate } from 'workbox-strategies'
import { AUDIO_CACHE, CONTENT_CACHE, isAppNavigation, isLessonAudio, isOfflineContent } from './lib/pwa/cache-rules'

declare let self: ServiceWorkerGlobalScope

// Pré-cache: o build, as fontes, os ícones e o motor em `/engine/`. A partida contra o computador
// funciona sem rede mesmo para quem nunca jogou (PWA-03).
precacheAndRoute(self.__WB_MANIFEST)

// Toda rota do app abre o `index.html` guardado; o roteador da página resolve o resto.
registerRoute(
  ({ request, url }) => request.mode === 'navigate' && isAppNavigation(url.pathname),
  createHandlerBoundToURL('/index.html'),
)

// Conteúdo já aberto: responde do cache na hora e atualiza por trás. Só resposta 200 é guardada.
// Nenhuma outra rota de `/v1` passa por aqui: auth, sync, `/v1/me*` e `/v1/puzzles/next` vão
// sempre à rede.
registerRoute(
  ({ request, url, sameOrigin }) => sameOrigin && isOfflineContent(request.method, url.pathname),
  new StaleWhileRevalidate({ cacheName: CONTENT_CACHE }),
)

// Falas das aulas: o nome muda quando o texto muda, então o que está guardado vale para sempre.
// O `<audio>` pede por pedaços, servidos da cópia inteira.
registerRoute(
  ({ request, url, sameOrigin }) => sameOrigin && isLessonAudio(request.method, url.pathname),
  new CacheFirst({
    cacheName: AUDIO_CACHE,
    plugins: [new CacheableResponsePlugin({ statuses: [200] }), new RangeRequestsPlugin()],
  }),
)

// Na primeira instalação assume a página aberta, para o offline valer desde a primeira visita.
// Uma versão nova não chega aqui sozinha: fica esperando o "Atualizar" (PWA-05).
clientsClaim()

self.addEventListener('message', (event) => {
  if ((event.data as { type?: unknown } | null)?.type === 'SKIP_WAITING') void self.skipWaiting()
})
