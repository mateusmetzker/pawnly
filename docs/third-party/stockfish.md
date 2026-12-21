# Stockfish

O motor de xadrez da partida contra o computador e da dica.

| | |
| --- | --- |
| Componente | Stockfish 19, build Stockfish.js "lite, single-threaded" em WebAssembly |
| Pacote | npm `stockfish` 19.0.2 (versão fixada no `package-lock.json`) |
| Licença | GNU General Public License, versão 3 (GPL-3.0) |
| Texto da licença | `Copying.txt` do pacote; o build o copia para `/engine/Copying.txt`, ao lado do motor |
| Código-fonte do build | <https://github.com/nmrugg/stockfish.js> (tag `v19.0.2`) |
| Código-fonte do Stockfish | <https://github.com/official-stockfish/Stockfish> |
| Rede neural | embutida no `.wasm`; redes "lite" de Chris Bao (sscg13), <https://tests.stockfishchess.org/nns?network_name=nn-61e7af4bb97d> |
| Autores | T. Romstad, M. Costalba, J. Kiiski, G. Linscott e os demais autores do Stockfish (arquivo `AUTHORS` do projeto); Stockfish.js por Nathan Rugg e Chess.com |

## Arquivos distribuídos

O `apps/web/scripts/copy-engine.mjs` copia três arquivos do pacote npm para `apps/web/public/engine/` antes do build e do dev. A pasta fica fora do git.

| Arquivo servido | Origem no pacote | Tamanho | SHA-256 |
| --- | --- | --- | --- |
| `/engine/stockfish-19-lite-single.js` | `bin/stockfish-19-lite-single.js` | 28 KB | `2ecba87750dc4dbd47085c1975610980f0cedba87ebab2e47a91f43ba5c3404c` |
| `/engine/stockfish-19-lite-single.wasm` | `bin/stockfish-19-lite-single.wasm` | 1,8 MB | `ee4f115bdb2d32cadf96cada104a05b5ec257d7ad6f57582190b49bc71f096de` |
| `/engine/Copying.txt` | `Copying.txt` | 35 KB | texto da GPL-3.0 |

Os arquivos vão como o pacote os publica, sem modificação. O build de uma thread não usa `SharedArrayBuffer`, então o site não precisa de isolamento de origem (COOP e COEP).

## Componente separado

O código do Pawnly é MIT. O Stockfish não é ligado nem importado por esse código: ele roda sozinho num Web Worker (o próprio arquivo do motor é o script do worker) e os dois só trocam texto no protocolo UCI, por `postMessage`. Quem fala com ele é `apps/web/src/lib/engine/`, atrás da interface `Engine`; trocar o motor por outro que fale UCI não muda o resto do app. O repositório não guarda cópia do motor nem código derivado dele.

Efeito para quem distribui: o site publicado (e o PWA instalado a partir dele) entrega o Stockfish junto do app, e essa distribuição segue a GPL-3.0 para o motor. Por isso o texto da licença vai em `/engine/Copying.txt` e esta página aponta o código-fonte correspondente. Quem hospeda uma cópia do Pawnly mantém os três arquivos juntos e este aviso. Decisão registrada no spec (Q-A) e em `.specs/STATE.md` (AD-008).

## Como o app usa o motor

- Níveis de 1 a 8: opção UCI `Skill Level` (0 a 20), profundidade e tempo máximo de `packages/core/src/game/levels.json`. O comando é `go depth D movetime T`: o motor para no que vier primeiro.
- Dica: `Skill Level 20`, `go depth 12 movetime 1000`.
- Sem resposta em 15 segundos, a tela mostra "O computador não respondeu" e "Tentar de novo" cria um worker novo.
- Testes: `apps/web/src/lib/engine/stockfish-real.test.ts` roda o mesmo arquivo do motor em Node, nos 8 níveis; `e2e/specs/s05-motor-real.spec.ts` joga contra ele no navegador.

## Atualizar a versão

1. Trocar a versão do pacote `stockfish` (passo do orquestrador: `package.json` e o lockfile são congelados para os slices).
2. Conferir os nomes dos arquivos em `apps/web/scripts/copy-engine.mjs` e em `ENGINE_URL` (`apps/web/src/lib/engine/index.ts`).
3. Atualizar a versão, a tag e os SHA-256 desta página.
4. Rodar `npx vitest run --project web apps/web/src/lib/engine` e `scripts/e2e-docker.sh 'e2e/specs/s05-*.spec.ts'`.
