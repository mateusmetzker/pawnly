# Pawnly

Aprenda xadrez do zero ao avançado: lições interativas, quebra-cabeças táticos, treino de aberturas com a CPU variando as respostas e partidas contra o computador. Tudo conta para a mesma sequência de dias. Código aberto (MIT), interface em português do Brasil, sem anúncios e sem enviar dado a terceiros.

O Pip, um peão vivo, acompanha cada tela: comemora o acerto, explica o erro com calma e nunca cobra.

## O que tem

| Área | O que faz |
| --- | --- |
| Lições | Trilha em três níveis; cada passo é um lance no tabuleiro, com dica quando o lance não é o esperado |
| Quebra-cabeças | Posições do banco aberto do Lichess, na faixa do seu rating |
| Aberturas | A CPU sorteia a variação e cada lance vem com a explicação |
| Jogar | Partida contra o computador em oito níveis, com dica e voltar lance |
| Progresso | Sequência de dias, semana, lições, rating e aberturas vistas |

Funciona sem conta: o progresso de convidado fica no aparelho. Com conta, o mesmo progresso aparece na web, no PWA e no app Flutter.

## Voz das aulas

A voz é do ElevenLabs, com uma voz para as aulas e outra para o Pip, Will Deep e Nikolas, registradas em `packages/content/scripts/voz.ts`. O áudio é pré-gerado e fica fora do git; o app nunca chama o serviço de voz. O áudio de lições que já existe é do Speechify e será refeito.

```bash
echo "$SUA_CHAVE" > ~/.config/pawnly/elevenlabs.key   # ou ELEVENLABS_API_KEY
node --import tsx packages/content/scripts/gerar-voz.ts --contar    # quantos caracteres faltam
node --import tsx packages/content/scripts/gerar-voz.ts             # grava em apps/web/public/voz e apps/mobile/assets/voz
node --import tsx packages/content/scripts/gerar-voz.ts --conferir  # exigido por live-up.sh e mobile.sh release
```

Gere antes de `scripts/live-up.sh` e de `scripts/mobile.sh apk`, que levam os arquivos junto. Sem eles o app usa a voz do aparelho ou só a legenda. O roteiro das falas está em cada lição de `packages/content/data/lessons/` (`gerar-aulas.ts` o reescreve a partir do texto da lição).

## Como rodar

Precisa de Node 22 e npm 9. Docker só para a stack inteira e para o e2e.

```bash
npm ci
```

### No Docker (a stack inteira)

Sobe o Postgres, a api e a web atrás do nginx, e publica só em `127.0.0.1:8480`:

```bash
docker compose -f compose.yaml -f compose.live.yaml up -d --build   # sobe (ou atualiza)
docker compose -f compose.yaml -f compose.live.yaml down            # derruba (com -v apaga também o banco)
```

Abra `http://localhost:8480`. O `compose.live.yaml` publica também num endereço de rede privada, que vem de `LIVE_TAILSCALE_IP`; fora de `localhost` e sem HTTPS o navegador não registra service worker, então instalar e usar offline só funcionam por `http://localhost:8480` (por túnel SSH, se a stack estiver em outra máquina).

`scripts/live-up.sh` é a publicação da VPS do autor, num Easypanel; `scripts/live-up.sh --check` confere a página e `/v1/health`.

### No modo de desenvolvimento

Dois terminais. A api sobe com um Postgres em memória (PGlite), sem Docker:

```bash
DATABASE_URL=pglite: npm run dev:api   # http://127.0.0.1:3000/v1/health
npm run dev:web                        # http://localhost:5173, com proxy de /v1 para a api
```

Com um Postgres de verdade, troque por `DATABASE_URL=postgres://usuario:senha@host:5432/banco`. A api aplica as migrações no boot.

## Páginas

| Endereço | O que é |
| --- | --- |
| `/` | Apresentação do projeto para quem quer usar e contribuir. O endereço do repositório se preenche em `apps/web/src/features/landing/links.ts` |
| `/app` | O app: início, trilha, treinar, progresso e ajustes |
| `/privacidade` | O que é coletado, em português, conforme a LGPD |
| `/licencas` | As licenças do Pawnly e de cada peça de terceiro |

## Testes

```bash
npm run gate                 # lint, typecheck e todos os testes de unidade, com o nome de cada um
scripts/e2e-docker.sh        # e2e no Docker: Playwright contra a stack inteira
```

Cada camada tem o seu projeto no vitest: `npx vitest run --project core`, `content`, `api` ou `web`. O nome de todo teste começa pelo ID do requisito que ele prova (`LES-03 ...`).

## Estrutura

| Pasta | O que é |
| --- | --- |
| `packages/core` | As regras, puras e sem I/O: xadrez, progresso, sequência de dias, e o contrato da API |
| `packages/content` | Lições, aberturas e quebra-cabeças em JSON, com validadores |
| `apps/api` | API REST `/v1` (Fastify e Postgres) |
| `apps/web` | Web e PWA (Vite e React) |
| `apps/mobile` | App Flutter, sobre a mesma API |
| `e2e` | Testes de ponta a ponta (Playwright) |
| `docker`, `compose.yaml` | Imagens e a stack |
| `prototype` | O protótipo de telas aprovado: abra `prototype/index.html` no navegador (sem build, sem rede) |

Documentos:

- Especificação: `.specs/features/pawnly-v1/spec.md`
- Design técnico e decisões: `.specs/features/pawnly-v1/design.md`
- Contrato da API: `openapi/pawnly-v1.json`
- Para quem desenvolve: `docs/desenvolvimento.md`
- Para quem quer contribuir: `CONTRIBUTING.md`

## Privacidade

O Pawnly coleta só e-mail, o hash da senha, o progresso e os ajustes, e não faz pedido a nenhum outro site: fontes, imagens e scripts saem da própria origem. O detalhe está em `/privacidade`, e os testes de `PRV-01` falham se o build ganhar um endereço de fora.

## Licença

O código e o conteúdo autoral (lições, explicações, peças, ícones e o Pip) são MIT: veja `LICENSE`.

O motor Stockfish é GPL-3.0 e entra como componente separado; os quebra-cabeças vêm do banco do Lichess (CC0); as fontes Inter e Inter Tight são OFL 1.1. A lista completa, com o caminho até o código-fonte de cada um, está em `THIRD_PARTY.md` e na página `/licencas`.
