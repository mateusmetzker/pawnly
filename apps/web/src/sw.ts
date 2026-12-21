// Service worker do Pawnly. S1: vazio e fora do build (o PWA está desligado em
// `pwa.config.ts`). O S7 é dono deste arquivo: pré-cache do build, das fontes e
// de `/engine/*`, e StaleWhileRevalidate para `GET /v1/content/*` (design T-11).
export {}
