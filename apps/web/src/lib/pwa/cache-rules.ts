/**
 * O que o service worker guarda além do build (design T-11). Regras puras, usadas por `src/sw.ts`
 * e pelo registro em `register.ts`, e testadas sem navegador.
 */

/** O cache do conteúdo já aberto: trilha, lições e aberturas. */
export const CONTENT_CACHE = 'pawnly-content-v1'

/**
 * Só o conteúdo público (`GET /v1/content/*`) fica guardado para abrir sem rede. Conta, sessão,
 * sync, partida (`/v1/me*`) e `/v1/puzzles/next` nunca entram: são de uma pessoa, ou o lote já
 * mora no IndexedDB.
 */
export function isOfflineContent(method: string, pathname: string): boolean {
  return method === 'GET' && pathname.startsWith('/v1/content/')
}

/**
 * Navegação que é uma rota do app e, por isso, abre o `index.html` guardado. A api fica com a
 * rede (o login do Google navega por `/v1/auth/google/*`), e arquivo também (`/engine/Copying.txt`).
 */
export function isAppNavigation(pathname: string): boolean {
  return !pathname.startsWith('/v1/') && !/\.[a-z0-9]+$/i.test(pathname)
}

/** O cache das falas das aulas: entra ao abrir a lição, não na instalação. */
export const AUDIO_CACHE = 'pawnly-voz-v1'

export function isLessonAudio(method: string, pathname: string): boolean {
  return method === 'GET' && /^\/voz\/[0-9a-f]{12}\.(mp3|json)$/.test(pathname)
}
