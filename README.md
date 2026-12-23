<div align="center">

<img src="apps/web/public/icons/pawnly-512.png" width="140" alt="Pip, o peão roxo de pelúcia que é o mascote do Pawnly">

# Pawnly

**Aprenda xadrez, um lance de cada vez.**<br>Lições, quebra-cabeças, aberturas e partidas contra o computador, em português do Brasil.

[![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-6B3FA0)](LICENSE) [![React 19](https://img.shields.io/badge/React-19-20232A?logo=react)](apps/web) [![Fastify 5](https://img.shields.io/badge/Fastify-5-20232A?logo=fastify)](apps/api) [![PostgreSQL 17](https://img.shields.io/badge/PostgreSQL-17-20232A?logo=postgresql)](compose.yaml) [![Flutter](https://img.shields.io/badge/Flutter-Android-20232A?logo=flutter)](apps/mobile)

[O que já faz](#o-que-já-faz) · [Como rodar](#como-rodar) · [App Android](#app-android) · [Como contribuir](#como-contribuir) · [Licenças](#licenças)

<img src="docs/img/apresentacao.webp" width="100%" alt="Página de apresentação do Pawnly, com o título Aprenda xadrez, um lance de cada vez, e um tabuleiro que já dá para jogar">

</div>

<br>

O **Pip**, um peão vivo, acompanha cada tela: comemora o acerto, explica o erro com calma e nunca cobra. Tudo o que você faz conta para a mesma sequência de dias. O código é aberto, não há anúncio e nenhum dado vai a terceiros.

O Pawnly tem versão web, que se instala como PWA e funciona offline, e app Android em Flutter, sobre a mesma API.

## O que já faz

<p align="center">
  <img src="docs/img/aula-de-abertura.webp" width="31%" alt="Aula da Defesa Eslava: o Pip mostra o lance no tabuleiro e explica a ideia">
  <img src="docs/img/lista-de-aberturas.webp" width="31%" alt="Lista de aberturas, com a cor, o nível e as variações vistas de cada uma">
  <img src="docs/img/partida.webp" width="31%" alt="Partida contra o computador, com oito níveis de força e o nome da abertura jogada">
</p>

| Área | O que tem |
| --- | --- |
| Lições | 36 lições em três níveis; cada passo é um lance no tabuleiro, com dica quando o lance não é o esperado |
| Quebra-cabeças | 600 posições do banco aberto do Lichess, na faixa do seu rating |
| Aberturas | 12 aberturas, com aula e treino: a CPU varia as respostas e cada lance vem com a explicação |
| Jogar | Partida contra o computador em oito níveis, com dica e voltar lance |
| Todo dia | Lance do dia, revisão dos erros e o caderno de figurinhas |
| Progresso | Sequência de dias, lições, rating e o roteiro até Grande Mestre |

Na web dá para usar sem conta: o progresso de convidado fica no aparelho. Com conta, o mesmo progresso aparece na web e no app Android, que exige conta.

## Como rodar

```bash
git clone https://github.com/mateusmetzker/pawnly && cd pawnly
```

### Com Docker, a stack inteira

Sobe o Postgres, a API e a web, só em `127.0.0.1:8480`:

```bash
docker compose -f compose.yaml -f compose.live.yaml up -d --build   # sobe ou atualiza
docker compose -f compose.yaml -f compose.live.yaml down            # derruba (com -v, apaga também o banco)
```

Abra `http://localhost:8480`. Fora de `localhost` e sem HTTPS o navegador não registra service worker: o app abre, mas não instala nem funciona offline.

Antes de expor a stack, defina `POSTGRES_PASSWORD` e `PUBLIC_ORIGIN` num `.env` na raiz: a senha padrão do banco serve só para uso local. O login com o Google é opcional: veja [docs/google-login.md](docs/google-login.md).

### Para desenvolver, sem Docker

Precisa de Node 22 e npm 9.

```bash
npm ci
DATABASE_URL=pglite: npm run dev:api   # API com Postgres em memória, em http://127.0.0.1:3000/v1/health
npm run dev:web                        # em outro terminal: http://localhost:5173, com proxy de /v1 para a API
```

Com um Postgres de verdade, use `DATABASE_URL=postgres://usuario:senha@host:5432/banco`. A API aplica as migrações ao subir.

## Testes

```bash
npm run gate            # lint, tipos e todos os testes de unidade
scripts/e2e-docker.sh   # ponta a ponta no Docker: Playwright contra a stack inteira
scripts/mobile.sh test  # app Flutter no Docker: análise, testes e contrato contra a API real
```

Para uma camada só: `npx vitest run --project core` (ou `content`, `api`, `web`).

## App Android

Compila no Docker, sem instalar o SDK:

```bash
scripts/mobile.sh apk      # APK de debug em apps/mobile/build/app/outputs/flutter-apk/app-debug.apk
scripts/mobile.sh release  # APK assinado, copiado para ~/.local/share/pawnly/apk/pawnly.apk
```

O APK de debug fala com `http://10.0.2.2:8480`, que é a sua máquina vista do emulador. Para um aparelho, e sempre no `release`, defina `MOBILE_API_BASE` com o endereço da API.

O `release` cria a chave de assinatura na primeira vez, em `~/.local/share/pawnly/keystore`. Guarde uma cópia: sem ela não dá para atualizar o app instalado. Ele também exige o áudio das aulas de abertura (veja abaixo).

## Configuração local

`cp live.local.example live.local` e troque os valores. O arquivo fica fora do git e guarda o endereço da sua instalação, a base da API do APK e o seu script de publicação, usado por `scripts/live-up.sh`. Nada disso é preciso para desenvolver.

## Voz das aulas

O Pip dá as aulas falando, com vozes do ElevenLabs e a legenda acompanhando cada palavra.

Os arquivos de áudio não ficam no git: são gerados por um script. Num clone novo, até você gerar os seus, a aula funciona com a voz do próprio aparelho ou só com a legenda. A geração usa a sua chave do ElevenLabs e gasta créditos da sua conta:

```bash
export ELEVENLABS_API_KEY=<SUA_CHAVE>
node --import tsx packages/content/scripts/gerar-voz.ts --contar    # quantos caracteres faltam
node --import tsx packages/content/scripts/gerar-voz.ts             # gera para a web e para o app
node --import tsx packages/content/scripts/gerar-voz.ts --conferir  # diz o que falta das aberturas
```

## Estrutura

| Pasta | O que é |
| --- | --- |
| `packages/core` | As regras, puras e sem I/O: xadrez, progresso, sequência de dias e o contrato da API |
| `packages/content` | Lições, aberturas e quebra-cabeças em JSON, com validadores |
| `apps/api` | API REST `/v1` (Fastify e Postgres); contrato em `openapi/pawnly-v1.json` |
| `apps/web` | Web e PWA (Vite e React) |
| `apps/mobile` | App Android (Flutter) |
| `e2e` | Testes de ponta a ponta (Playwright) |
| `docker`, `scripts` | Imagens, testes no Docker e publicação |

## Como contribuir

Comece pelo [`CONTRIBUTING.md`](CONTRIBUTING.md); [docs/desenvolvimento.md](docs/desenvolvimento.md) mostra onde cada coisa mora.

O que mais falta é **revisão de quem joga xadrez**: as lições e as explicações passaram só por validadores automáticos, que pegam lance ilegal, mas não explicação errada.

## Privacidade

O Pawnly guarda só e-mail, hash da senha, progresso e ajustes, e as páginas não pedem nada a outros sites. O detalhe está em `/privacidade`, no próprio app.

## Licenças

O código e os textos do projeto são [MIT](LICENSE). Estas partes têm licença própria:

- **Stockfish**, o motor: GPL-3.0. Quem distribuir o APK ou hospedar a web com o motor segue a GPL-3.0 para ele.
- **Peças do tabuleiro**, de Colin M.L. Burnett: BSD de 3 cláusulas.
- **Fontes** Bricolage Grotesque e Figtree: SIL Open Font License 1.1.
- **Quebra-cabeças** do Lichess: CC0 1.0.

A lista completa, com o código-fonte de cada um, está em [`THIRD_PARTY.md`](THIRD_PARTY.md).

<div align="center">

<img src="docs/img/turma.webp" width="640" alt="O Pip à frente dos colegas de pelúcia: o cavalo, o bispo, a torre, a dama e o rei, sobre um tabuleiro de madeira">

**O tabuleiro está montado. Sua vez.**

</div>
