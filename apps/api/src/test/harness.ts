import type { Content } from '@pawnly/content'
import { type Rng, seededRng } from '@pawnly/core'
import type { FastifyInstance } from 'fastify'
import { comFalas } from '../../../../packages/content/scripts/roteiro-abertura'
import { buildApp } from '../app'
import { baseConfig, type Config } from '../config'
import { type Db, MIGRATIONS_DIR, migrate, pgliteDb } from '../db'

/**
 * Apoio dos testes de api: conteúdo de mentira, config de teste e a api
 * montada sobre um PGlite em memória já migrado. Use uma instância de PGlite
 * por arquivo de teste (`beforeAll`), que ela leva de 2 a 4 s para subir.
 */

/** Conteúdo pequeno e inventado: os testes de rota não dependem do conteúdo real. */
export function fixtureContent(): Content {
  return {
    trail: {
      levels: [
        { id: 'iniciante', title: 'Iniciante', lessons: ['torre-anda', 'bispo-anda'] },
        { id: 'intermediario', title: 'Intermediário', lessons: ['dama-anda'] },
        { id: 'avancado', title: 'Avançado', lessons: [] },
      ],
    },
    lessons: {
      'torre-anda': {
        id: 'torre-anda',
        title: 'A torre',
        minutes: 3,
        icon: 'rook',
        steps: [
          {
            fen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1',
            instruction: 'A torre anda em linha reta. Leve a torre de a1 para a8.',
            expected: ['a1a8'],
            hint: 'Siga pela coluna a até o fim do tabuleiro.',
            success: 'Isso, a torre cruzou o tabuleiro!',
          },
          {
            fen: 'R3k3/8/8/8/8/8/8/4K3 w - - 0 1',
            instruction: 'Agora pela fileira: leve a torre de a8 para d8.',
            expected: ['a8d8'],
            hint: 'Ande para o lado, pela fileira 8.',
            success: 'Boa, a torre também anda de lado.',
          },
          {
            fen: '3Rk3/8/8/8/8/8/8/4K3 b - - 0 1',
            instruction: 'O rei preto está em xeque. Capture a torre com o rei.',
            expected: ['e8d8'],
            hint: 'O rei captura a peça que está ao lado dele.',
            success: 'Certo, o rei capturou a torre.',
          },
        ],
      },
      'bispo-anda': {
        id: 'bispo-anda',
        title: 'O bispo',
        minutes: 4,
        icon: 'bishop',
        steps: [
          {
            fen: '4k3/8/8/8/8/8/8/2B1K3 w - - 0 1',
            instruction: 'O bispo anda na diagonal. Leve o bispo de c1 para h6.',
            expected: ['c1h6'],
            hint: 'Suba pela diagonal das casas escuras.',
            success: 'Isso, o bispo foi longe na diagonal!',
          },
        ],
      },
      'dama-anda': {
        id: 'dama-anda',
        title: 'A dama',
        minutes: 5,
        icon: 'queen',
        steps: [
          {
            fen: '4k3/8/8/8/8/8/8/3QK3 w - - 0 1',
            instruction: 'A dama anda como torre e como bispo. Leve a dama de d1 para d7.',
            expected: ['d1d7'],
            hint: 'Suba pela coluna d.',
            success: 'Muito bem, a dama chegou perto do rei.',
          },
        ],
      },
    },
    openings: (
      [
        {
          id: 'italiana',
          name: 'Abertura Italiana',
          color: 'white',
          level: 'Iniciante',
          summary: 'Desenvolve rápido e mira f7.',
          variations: [
            {
              id: 'giuoco-piano',
              name: 'Giuoco Piano',
              weight: 2,
              tip: 'o caminho mais clássico',
              keyIdeas: ['Mirar f7 com o bispo', 'Rocar cedo'],
              reviewedBy: 'revisão automática',
              line: [
                { san: 'e4', why: 'O peão vai a e4 e ocupa o centro.' },
                { san: 'e5', why: 'As Pretas respondem em e5 e disputam o centro.' },
              ],
            },
            {
              id: 'dois-cavalos',
              name: 'Dois Cavalos',
              weight: 1,
              tip: 'um jogo mais agudo',
              keyIdeas: ['Atacar e4', 'Aceitar um jogo agudo'],
              reviewedBy: 'revisão automática',
              line: [
                { san: 'e4', why: 'O peão vai a e4 e ocupa o centro.' },
                { san: 'e5', why: 'As Pretas respondem em e5 e disputam o centro.' },
              ],
            },
          ],
        },
        {
          id: 'siciliana',
          name: 'Defesa Siciliana',
          color: 'black',
          level: 'Intermediário',
          summary: 'As Pretas lutam pelo centro pelo flanco.',
          variations: [
            {
              id: 'najdorf',
              name: 'Najdorf',
              weight: 1,
              tip: 'a mais jogada pelos campeões',
              keyIdeas: ['Controlar b5', 'Preparar e5'],
              reviewedBy: 'revisão automática',
              line: [
                { san: 'e4', why: 'O peão vai a e4 e ocupa o centro.' },
                { san: 'c5', why: 'O peão vai a c5 e ataca d4 pelo flanco.' },
              ],
            },
          ],
        },
      ] as const
    ).map((opening) => comFalas(structuredClone(opening) as never)),
    puzzles: [],
  }
}

/** Config de teste: os defaults, sem log. */
export function testConfig(overrides: Partial<Config> = {}): Config {
  return baseConfig({ logLevel: 'silent', ...overrides })
}

/** Um `Db` novo em memória, já com as migrações do repositório aplicadas. */
export async function migratedDb(): Promise<Db> {
  const db = pgliteDb()
  await migrate(db, MIGRATIONS_DIR)
  return db
}

export interface TestAppOptions {
  db: Db
  content?: Content
  config?: Partial<Config>
  clock?: () => Date
  random?: Rng
  oidc?: unknown
  /** Roda antes do `ready`: o lugar de registrar uma rota só do teste. */
  setup?: (app: FastifyInstance) => void | Promise<void>
}

/** A api pronta para `app.inject`, com tudo injetado. Feche com `app.close()`; o `Db` é de quem o criou. */
export async function startTestApp(options: TestAppOptions): Promise<FastifyInstance> {
  const deps = {
    db: options.db,
    content: options.content ?? fixtureContent(),
    config: testConfig(options.config),
    clock: options.clock ?? (() => new Date('2026-12-20T15:00:00.000Z')),
    random: options.random ?? seededRng(1),
  }
  const app = await buildApp(options.oidc === undefined ? deps : { ...deps, oidc: options.oidc })
  await options.setup?.(app)
  await app.ready()
  return app
}
