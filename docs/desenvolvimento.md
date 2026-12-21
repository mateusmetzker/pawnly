# Desenvolvimento

Como instalar, testar e entregar um slice do Pawnly sem tocar em arquivo comum. O contrato de quem é dono de cada pasta está em `.specs/features/pawnly-v1/design.md`, "Folder map and slice ownership".

## Instalar

Node 22 e npm 9.

```bash
npm ci        # na raiz; instala os cinco workspaces
```

Cada worktree precisa do próprio `npm ci`: o e2e no Docker usa o `node_modules` do repositório montado.

`package.json`, `package-lock.json` e o contrato (`packages/core/src/contract/`) são congelados desde o S1. Precisou de dependência nova ou de mudança no contrato: pare e avise o orquestrador.

## Camadas de teste

| Camada | Comando | Onde ficam |
| --- | --- | --- |
| Regras puras | `npx vitest run --project core` | `packages/core/src/**/*.test.ts` |
| Conteúdo | `npx vitest run --project content` | `packages/content/src/**/*.test.ts` |
| API (PGlite em memória) | `npx vitest run --project api` | `apps/api/src/**/*.test.ts` |
| Web (jsdom, IndexedDB falso) | `npx vitest run --project web` | `apps/web/src/**/*.test.{ts,tsx}` |
| Ponta a ponta | `scripts/e2e-docker.sh [arquivos]` | `e2e/specs/sNN-*.spec.ts` |

- `npm run gate`: lint (Biome), typecheck e todos os testes de unidade, com o nome de cada um.
- `npm run test:names`: só os testes, com os nomes.
- `npm run lint:fix`: o Biome formata e organiza os imports.
- `npm run openapi`: regenera `openapi/pawnly-v1.json`. Um teste falha se o arquivo commitado diferir do gerado. Dentro do sandbox dos agentes, o `tsx` chamado pelo CLI falha; o script já usa `node --import tsx`.

Regras dos testes:

- O nome começa pelo ID do requisito que o teste prova: `LES-03 avança ao próximo passo em até 500 ms`.
- O teste nasce do critério do spec, não do código. Controle de tela se testa com o gesto do critério (clicar, digitar) e o que a tela mostra depois.
- Nada de `skip`, `only` ou asserção afrouxada para passar.

## E2E no Docker, a partir de um worktree

```bash
scripts/e2e-docker.sh 'e2e/specs/s03-*.spec.ts'
```

- Roda fora do sandbox dos agentes (o socket do Docker é negado dentro dele).
- O projeto do Compose se chama `pawnly-e2e-<hash do caminho do repositório>`: worktrees diferentes rodam ao mesmo tempo sem colidir, e nenhuma porta é publicada.
- O script constrói as imagens, sobe `db`, `api`, `web` e `mock-oidc`, roda o Playwright num container que divide a rede do `web` (a página abre `http://localhost`, mesma origem da api e contexto seguro) e derruba tudo no fim, com os volumes.
- Os argumentos vão para o `playwright test`: `--project=desktop-claro`, `-g "LES-03"`.
- `E2E_KEEP=1` deixa a stack de pé para investigar; o script imprime o comando para derrubar.
- Falhas deixam trace e captura em `e2e/test-results/`.

Nomes de arquivo são contrato:

| Nome | Onde roda |
| --- | --- |
| `sNN-*.spec.ts` | `desktop-claro` (1280x800) e `mobile-escuro` (390x844, toque) |
| `*matriz.spec.ts` | os quatro projetos de tela |
| `*offline.spec.ts` | só o projeto `offline`, por último e em série |
| `*motor-real.spec.ts` | só `desktop-claro` |

Toda spec importa `test` e `expect` de `../support/fixtures`. A fixture `diario` falha o teste se a página pedir algo a outra origem (N4) e guarda erros de console, de página e violações da CSP para a spec conferir. Apoio pronto em `e2e/support/`:

- `conteudo.ts`: lê a trilha e as lições do checkout. Jogue os lances que o conteúdo manda, não lances fixos.
- `tabuleiro.ts`: `jogar(page, 'g1f3')`, `jogarPeloTeclado`, `digitarLance`, `jogarOutroLance`, `pecaEm`.
- `tempo.ts`: `medirAte` e `tempoMedido` medem dentro da página, do gesto até a mudança no DOM. Servem também para ver um estado que some rápido.
- `rotas.ts`: todas as rotas do app e `rotasPresentes()` para a matriz.
- `offline.ts`: `ficarOffline(context)` e `voltarOnline(context)`.
- `conta.ts`: `novaConta(request)` e `entrarComSessao(page, sessao)`.

## Como um slice se registra sem tocar em arquivo comum

### Uma feature da web

Crie a pasta `apps/web/src/features/<nome>/` com:

```ts
// feature.ts
import { defineFeature } from '../../app/feature'
import { QuebraCabecas } from './QuebraCabecas'

export default defineFeature({
  id: 'quebra-cabecas',
  routes: [{ path: '/app/quebra-cabecas', Component: QuebraCabecas }],
  nav: { labelKey: 'quebra-cabecas.nav', icon: 'puzzle', order: 30, tab: 'treinar', group: 'treinar' },
  homeCard: { order: 30, Component: PuzzleCard },
})
```

O registro (`app/registry.ts`) junta todo `features/*/feature.ts` por glob. Com isso:

- **Rota**: `path` sob `/app` fica dentro da casca; fora dela (`/`, `/privacidade`) é página solta. `immersive: true` tira as abas no celular.
- **Navegação**: `order` reservadas: início 10, trilha 20, hub Treinar 25, quebra-cabeças 30, aberturas 40, jogar 50, progresso 60. Com `group: 'treinar'` (e `tab: 'treinar'`) a feature entra no hub Treinar, na barra lateral do desktop e debaixo da aba Treinar do celular. Sem `group`, vira aba própria.
- **Tela inicial**: `homeCard` é um cartão ou uma lista de cartões. Ordem abaixo de 30 fica na coluna principal; o resto, ao lado da sequência.
- **Ajustes**: `settingsLinks: [{ labelKey, to, icon, order }]` aparece na tela de ajustes.
- Id, rota ou `order` repetidos fazem o registro falhar com o nome de quem colidiu.

Uma tela que precisa do registro usa `useRegistry()` de `app/useRegistry`; nunca importe `app/registry` de dentro de uma feature.

### Textos

Crie `features/<nome>/i18n/pt-BR.json`. O carregador (`lib/i18n`) junta todos por glob.

- As chaves começam pelo nome da pasta: `{ "quebra-cabecas": { "titulo": "..." } }` vira `quebra-cabecas.titulo`.
- `t('chave', { nome })` troca `{nome}`. `tn('chave', n)` usa `chave.one` e `chave.other` (e `chave.zero`, se existir).
- Toda frase do Pip tem um segmento `pip` na chave (`quebra-cabecas.pip.acerto`). Os testes de `lib/i18n` cobram dela até 100 caracteres e, de todo texto, nenhuma expressão de culpa, ameaça ou urgência.
- Nenhum texto fica no TSX: um teste varre os arquivos e falha com texto solto ou `aria-label`, `placeholder`, `title` e `alt` escritos no código.
- Chave sem texto falha no teste. A mesma chave em dois arquivos falha na carga.
- O vocabulário de domínio (peças, níveis, motivos de fim) está em `core.*`, vindo de `packages/core/src/i18n/pt-BR.json`.

### Estado, conteúdo e api na web

- `appendEvent(kind, payload)` de `lib/store` grava a atividade no aparelho e devolve `{ snapshot, previous, celebrations }`. Só conte a atividade na tela depois que ele resolver.
- `useSnapshot()` é o que a tela lê. `kv.get/set` guarda documentos do dono atual; `gameDoc.load/save` guarda a partida.
- `useTrail()`, `useLesson(id)`, `useOpenings()`, `useOpening(id)` devolvem `{ state, data, error, retry }`; `state` e `retry` entram direto no `<LoadState>`.
- Outra rota da api: `callApi(ROUTES.x, { params, query, body })` de `lib/api`. Falha sempre com `ApiError` (`code` do contrato, ou `network`).
- Sessão (`lib/session`), sync (`lib/sync`), PWA (`lib/pwa`) e motor (`lib/engine`) têm dono. O boot (`main.tsx`) e a casca já chamam `currentOwner()`, `subscribeSession`, `syncEngine.start()`, `startPwa()` e `<UpdatePrompt />`; quem implementa mantém esses nomes e não edita o boot.
- Para o sync: `store.onAppend`, `store.listPending()`, `store.applySync({ accepted, rejected, state })`, `store.adoptGuestEvents()`, `store.dropOwner(owner)`, `store.open(owner)`.

### Testes de tela

`apps/web/src/test/harness.tsx` sobe o app inteiro num roteador em memória:

```ts
const app = await renderApp('/app/licao/o-peao', { seed: async (store) => { await store.appendEvent(...) } })
await playMove(app.user, 'e2', 'e4')
```

- A api falsa serve um conteúdo fixo (`test/fixture-content.ts`: `o-peao`, `o-cavalo`, `a-torre`), que não muda quando o conteúdo de verdade cresce. `api.fail(path, status)` e `api.respond('GET /v1/me', 200, corpo)` preparam outras respostas.
- `registry` troca o registro (para testar uma feature que ainda não existe na árvore).
- `freezeTimers()` liga o relógio falso depois de a tela montar e devolve um `user` que anda com ele; desfaça com `vi.useRealTimers()` e `vi.unstubAllGlobals()` no `afterEach`.
- `mockMatchMedia(WIDE_QUERY, true)` de `test/setup` põe a tela em modo desktop; `mockMatchMedia('(prefers-color-scheme: dark)', true)`, em tema escuro.

### Um módulo da api

Cada pasta `apps/api/src/modules/<nome>/` tem um `routes.ts` que exporta um plugin Fastify por padrão; `app.ts` carrega todas por leitura de diretório. As rotas do contrato já existem e respondem 501. Para implementar, troque o `notImplemented` pelo handler:

```ts
import { ROUTES } from '@pawnly/core'
import { AppError } from '../../plugins/errors'
import { defineRoute } from '../../plugins/routes'

export default async function puzzlesRoutes(app: FastifyInstance) {
  defineRoute(app, ROUTES.puzzlesNext, async (request) => {
    // request.query chega validado e tipado pelo contrato
    return { puzzles: [] }
  })
}
```

- Nenhum módulo escreve schema: método, caminho, corpo, resposta, limite de taxa e a guarda de sessão saem de `ROUTES` (`packages/core/src/contract/routes.ts`). Assim o OpenAPI commitado não muda quando o 501 vira implementação.
- `app.deps` traz `db`, `content`, `config`, `clock`, `random` e `oidc` (injeção de teste). Erro é `throw new AppError(status, code, message, details?)`.
- Rota com `auth: true` passa por `app.requireUser` e recebe `request.user.id`. Toda função de repositório exige `userId`.
- Limpeza periódica: `app.addMaintenanceTask(nome, fn)`; roda no boot e a cada hora.
- Banco: só pela interface `Db` (`query`, `exec`, `transaction`, `session`). Dentro de `transaction` use o `tx`, nunca o `db` de fora. Parâmetro `jsonb` vai com `JSON.stringify`. `count(*)` volta número e coluna `date` volta `'YYYY-MM-DD'` nas duas implementações.
- Migração: `apps/api/migrations/NNNN_nome.sql`, na faixa do slice (ver o README de lá).
- Teste: `migratedDb()` e `startTestApp({ db })` de `src/test/harness.ts`, um PGlite por arquivo.

### Regras e conteúdo

- Regra que muda o que a pessoa vê fica em `packages/core/src/<domínio>/`, na pasta do dono. Os stubs do S1 devolvem um valor neutro e dizem, no comentário, a regra do design que falta.
- Toda mudança de posição passa por `tryMove` (ou `tryUci`, `trySan`, `replay`) de `chess/position`. Nada fora dessa pasta importa o chess.js.
- Conteúdo: `packages/content/data/` (`trail.json`, `lessons/<id>.json`, `openings/*.json`, `puzzles/*.json` com uma lista por arquivo). O validador do dono (`src/validate/<tipo>.ts`) devolve a lista de violações; `loadContent` recusa conteúdo com qualquer uma.

### Uma spec de e2e

Crie `e2e/specs/sNN-<assunto>.spec.ts` (o prefixo é o do slice). O gate do slice roda `scripts/e2e-docker.sh 'e2e/specs/sNN-*.spec.ts'`.

## Commit

Um commit por slice, em Conventional Commits e PT-BR, sem `Co-Authored-By` e sem link de sessão. Antes: `npm run gate`, o e2e do slice e `python3 <skill>/scripts/check_commit.py --message "<mensagem>"`.
