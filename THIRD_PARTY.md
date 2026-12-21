# Terceiros

O código e o conteúdo autoral do Pawnly são MIT (`LICENSE`). Esta é a lista do que vem de outros projetos, com a licença de cada um e o caminho até o código-fonte. A mesma lista, resumida, está na página `/licencas` do app.

Quando existe um arquivo em `docs/third-party/` com o detalhe de uma peça (versão exata, data, filtros), ele vem citado na linha.

## Distribuído com o app

| Item | Uso | Licença | Código-fonte | Onde fica |
| --- | --- | --- | --- | --- |
| Stockfish (pacote npm `stockfish` 19.0.2, Stockfish.js, build lite single-thread em WASM) | O computador contra quem a pessoa joga | GPL-3.0 | https://github.com/official-stockfish/Stockfish (motor) e https://github.com/nmrugg/stockfish.js (compilação em WASM) | Copiado no build para `apps/web/public/engine/` (fora do git) e servido em `/engine/`, junto com o texto da licença (`Copying.txt`). Detalhe em `docs/third-party/stockfish.md` |
| Banco de quebra-cabeças do Lichess | Os quebra-cabeças táticos | CC0 1.0 | https://database.lichess.org/#puzzles | `packages/content/data/puzzles/`; cada item guarda `source`, `sourceUrl` e `license`. Detalhe em `docs/third-party/lichess.md` |
| Inter e Inter Tight | As fontes da interface | SIL Open Font License 1.1 | https://github.com/rsms/inter e https://github.com/googlefonts/inter-tight | `apps/web/src/styles/fonts/` (web) e `apps/mobile/assets/fonts/` (app) |

O Stockfish é um componente separado: o Pawnly não muda o motor e só fala com ele pelo protocolo UCI, atrás de uma interface. Os binários distribuídos do motor seguem a GPL-3.0; o resto do código segue MIT.

## Bibliotecas do app da web

| Item | Licença | Código-fonte |
| --- | --- | --- |
| React e React DOM 19 | MIT | https://github.com/facebook/react |
| React Router 8 | MIT | https://github.com/remix-run/react-router |
| chess.js 1.4 (regras do xadrez) | BSD-2-Clause | https://github.com/jhlywa/chess.js |
| Zod 4 | MIT | https://github.com/colinhacks/zod |
| idb 8 | ISC | https://github.com/jakearchibald/idb |
| Workbox 7 (service worker) | MIT | https://github.com/GoogleChrome/workbox |

## App Flutter

| Item | Uso | Licença | Código-fonte |
| --- | --- | --- | --- |
| Stockfish 18 pelo plugin `stockfish` 1.8.1 | O computador no app Android e iOS | GPL-3.0 | https://github.com/ArjanAswal/stockfish e https://github.com/official-stockfish/Stockfish; cópia em `apps/mobile/third_party/stockfish/`. Detalhe em `docs/third-party/stockfish-flutter.md` |
| Flutter | Framework do app | BSD-3-Clause | https://github.com/flutter/flutter |
| `chess` 0.8.1 (regras do xadrez) | Regras no app | BSD-2-Clause | https://pub.dev/packages/chess |
| `flutter_svg` | Desenho das peças e do Pip | MIT | https://pub.dev/packages/flutter_svg |
| `http` e `shared_preferences` | Rede e armazenamento no aparelho | BSD-3-Clause | https://pub.dev/packages/http e https://pub.dev/packages/shared_preferences |

O APK leva o motor junto, então quem distribuir o APK segue a GPL-3.0.

## Bibliotecas do servidor

| Item | Licença | Código-fonte |
| --- | --- | --- |
| Fastify 5 e os plugins `@fastify/cookie`, `@fastify/rate-limit`, `@fastify/swagger` | MIT | https://github.com/fastify |
| fastify-plugin | MIT | https://github.com/fastify/fastify-plugin |
| fastify-type-provider-zod | MIT | https://github.com/turkerdev/fastify-type-provider-zod |
| node-postgres (`pg`) | MIT | https://github.com/brianc/node-postgres |
| PGlite (banco em memória dos testes e do modo de desenvolvimento) | Apache-2.0 | https://github.com/electric-sql/pglite |
| `@node-rs/argon2` | MIT | https://github.com/napi-rs/node-rs |
| openid-client | MIT | https://github.com/panva/openid-client |
| tsx | MIT | https://github.com/privatenumber/tsx |

## Ferramentas de desenvolvimento e de teste

Não vão para quem usa o app.

| Item | Licença |
| --- | --- |
| TypeScript | Apache-2.0 |
| Vite, `@vitejs/plugin-react`, vite-plugin-pwa | MIT |
| Vitest | MIT |
| Biome | MIT ou Apache-2.0 |
| Playwright | Apache-2.0 |
| Testing Library | MIT |
| jsdom | MIT |
| fake-indexeddb | Apache-2.0 |

## Imagens Docker

Usadas para rodar a stack e os testes; não fazem parte do código do Pawnly.

| Imagem | Licença do software |
| --- | --- |
| `postgres:17-alpine` | PostgreSQL License |
| `nginx:1.27-alpine` | BSD-2-Clause |
| `node:22-alpine` | MIT |
| `mcr.microsoft.com/playwright` | Apache-2.0 |
| `ghcr.io/navikt/mock-oauth2-server` (só no e2e) | MIT |

## Desenho próprio

As peças do tabuleiro, os ícones, a marca e o Pip são desenhos do próprio projeto, em SVG, sob a licença MIT. Nenhuma imagem de terceiro entra no app.
