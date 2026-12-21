import { loadContent } from '@pawnly/content'
import { ErrorBodySchema, type Puzzle, PuzzlesNextResponseSchema } from '@pawnly/core'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Db } from '../../db'
import { fixtureContent, migratedDb, startTestApp } from '../../test/harness'

function puzzle(id: string, rating: number): Puzzle {
  return {
    id,
    fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
    lastMove: 'g7g8',
    solution: ['a1a8'],
    rating,
    goal: { type: 'mate', moves: 1 },
    themes: ['mateIn1', 'backRankMate'],
    source: 'lichess',
    sourceUrl: `https://lichess.org/training/${id}`,
    license: 'CC0-1.0',
  }
}

/** 30 quebra-cabeças de 500 a 700 (a janela do rating 600), 2 nas bordas de fora e 25 perto de 1500. */
const POOL: Puzzle[] = [
  ...Array.from({ length: 30 }, (_, index) => puzzle(`perto${index}`, 500 + Math.round((index * 200) / 29))),
  puzzle('abaixo', 499),
  puzzle('acima', 701),
  ...Array.from({ length: 25 }, (_, index) => puzzle(`meio${index}`, 1450 + index * 4)),
]

async function next(app: FastifyInstance, query: string) {
  const response = await app.inject({ method: 'GET', url: `/v1/puzzles/next${query}` })
  return { status: response.statusCode, body: response.json() as unknown }
}

async function nextPuzzles(app: FastifyInstance, query: string): Promise<Puzzle[]> {
  const { status, body } = await next(app, query)
  expect(status).toBe(200)
  return PuzzlesNextResponseSchema.parse(body).puzzles
}

describe('GET /v1/puzzles/next', () => {
  let db: Db
  let app: FastifyInstance

  beforeAll(async () => {
    db = await migratedDb()
    app = await startTestApp({ db, content: { ...fixtureContent(), puzzles: POOL } })
  })

  afterAll(async () => {
    await app.close()
    await db.close()
  })

  it('PUZ-05 para uma conta nova (rating 600) devolve 20 quebra-cabeças, todos a até 100 pontos de 600', async () => {
    const puzzles = await nextPuzzles(app, '?rating=600')
    expect(puzzles).toHaveLength(20)
    expect(new Set(puzzles.map((item) => item.id)).size).toBe(20)
    for (const item of puzzles) {
      expect(item.rating).toBeGreaterThanOrEqual(500)
      expect(item.rating).toBeLessThanOrEqual(700)
    }
  })

  it('PUZ-05 a janela acompanha o rating pedido: em 1500 só vêm os de 1400 a 1600', async () => {
    const puzzles = await nextPuzzles(app, '?rating=1500&count=20')
    expect(puzzles).toHaveLength(20)
    for (const item of puzzles) expect(Math.abs(item.rating - 1500)).toBeLessThanOrEqual(100)
    expect(puzzles.every((item) => item.id.startsWith('meio'))).toBe(true)
  })

  it('PUZ-05 count escolhe o tamanho do lote, de 1 a 20', async () => {
    expect(await nextPuzzles(app, '?rating=600&count=1')).toHaveLength(1)
    expect(await nextPuzzles(app, '?rating=600&count=7')).toHaveLength(7)
  })

  it('PUZ-05 não repete os ids de exclude enquanto houver quebra-cabeça novo na janela', async () => {
    const exclude = Array.from({ length: 10 }, (_, index) => `perto${index}`)
    const puzzles = await nextPuzzles(app, `?rating=600&count=20&exclude=${exclude.join(',')}`)
    expect(puzzles).toHaveLength(20)
    for (const item of puzzles) expect(exclude).not.toContain(item.id)
  })

  it('PUZ-05 quando faltam novos, completa com já resolvidos da mesma janela e nunca traz outra dificuldade', async () => {
    const exclude = Array.from({ length: 28 }, (_, index) => `perto${index}`)
    const puzzles = await nextPuzzles(app, `?rating=600&count=20&exclude=${exclude.join(',')}`)
    expect(puzzles).toHaveLength(20)
    // os dois que faltavam vêm primeiro
    expect(
      puzzles
        .slice(0, 2)
        .map((item) => item.id)
        .sort(),
    ).toEqual(['perto28', 'perto29'])
    for (const item of puzzles) expect(Math.abs(item.rating - 600)).toBeLessThanOrEqual(100)
  })

  it('PUZ-05 sem nenhum quebra-cabeça na janela, o lote vem vazio', async () => {
    expect(await nextPuzzles(app, '?rating=1000')).toEqual([])
  })

  it('PUZ-07 cada quebra-cabeça servido leva a fonte, o link de origem e a licença', async () => {
    const [first] = await nextPuzzles(app, '?rating=600&count=1')
    expect(first).toMatchObject({ source: 'lichess', license: 'CC0-1.0' })
    expect(first?.sourceUrl).toBe(`https://lichess.org/training/${first?.id}`)
    // o que sai é o item do conteúdo, inteiro
    expect(first).toEqual(POOL.find((item) => item.id === first?.id))
  })

  it('PUZ-05 a rota é pública: responde sem token', async () => {
    const response = await app.inject({ method: 'GET', url: '/v1/puzzles/next?rating=600' })
    expect(response.statusCode).toBe(200)
    expect(response.headers['content-type']).toMatch(/application\/json/)
  })

  it.each([
    ['sem rating', ''],
    ['rating abaixo de 600', '?rating=599'],
    ['rating acima de 2000', '?rating=2001'],
    ['rating que não é número', '?rating=forte'],
    ['count zero', '?rating=600&count=0'],
    ['count acima de 20', '?rating=600&count=21'],
    ['id de exclude fora do formato', '?rating=600&exclude=a.b'],
    ['mais de 200 ids em exclude', `?rating=600&exclude=${Array.from({ length: 201 }, (_, i) => `p${i}`).join(',')}`],
    ['parâmetro desconhecido', '?rating=600&nivel=3'],
  ])('PUZ-05 pedido inválido (%s) responde 400 validation_error', async (_name, query) => {
    const { status, body } = await next(app, query)
    expect(status).toBe(400)
    expect(ErrorBodySchema.parse(body).error.code).toBe('validation_error')
  })

  it('PUZ-05 aceita até 200 ids em exclude', async () => {
    const exclude = Array.from({ length: 200 }, (_, index) => `p${index}`).join(',')
    expect((await next(app, `?rating=600&exclude=${exclude}`)).status).toBe(200)
  })
})

describe('GET /v1/puzzles/next: limite de taxa', () => {
  let db: Db
  let app: FastifyInstance

  beforeAll(async () => {
    db = await migratedDb()
    app = await startTestApp({
      db,
      content: { ...fixtureContent(), puzzles: POOL },
      config: { rateLimit: { public: 3, auth: 20, account: 60 } },
    })
  })

  afterAll(async () => {
    await app.close()
    await db.close()
  })

  it('PUZ-05 passou do limite de pedidos por minuto, responde 429 rate_limited', async () => {
    for (let index = 0; index < 3; index++) expect((await next(app, '?rating=600')).status).toBe(200)
    const { status, body } = await next(app, '?rating=600')
    expect(status).toBe(429)
    expect(ErrorBodySchema.parse(body).error.code).toBe('rate_limited')
  })
})

describe('GET /v1/puzzles/next: conteúdo real do repositório', () => {
  let db: Db
  let app: FastifyInstance
  const content = loadContent()

  beforeAll(async () => {
    db = await migratedDb()
    app = await startTestApp({ db, content, config: { rateLimit: { public: 100_000, auth: 20, account: 60 } } })
  })

  afterAll(async () => {
    await app.close()
    await db.close()
  })

  it('PUZ-05 em qualquer rating de 600 a 2000 a api entrega um lote completo de 20 dentro da janela', async () => {
    for (let rating = 600; rating <= 2000; rating += 50) {
      const puzzles = await nextPuzzles(app, `?rating=${rating}`)
      expect(puzzles, `rating ${rating}`).toHaveLength(20)
      for (const item of puzzles) expect(Math.abs(item.rating - rating), `${item.id}`).toBeLessThanOrEqual(100)
    }
  })

  it('PUZ-05 mandando os resolvidos em exclude, a pessoa recebe quebra-cabeças novos até a janela acabar', async () => {
    const window = content.puzzles.filter((item) => Math.abs(item.rating - 600) <= 100)
    const seen = new Set<string>()
    // três lotes seguidos de 20 não repetem nada
    for (let round = 0; round < 3; round++) {
      const puzzles = await nextPuzzles(app, `?rating=600&exclude=${[...seen].join(',')}`)
      expect(puzzles).toHaveLength(20)
      for (const item of puzzles) {
        expect(seen.has(item.id), item.id).toBe(false)
        seen.add(item.id)
      }
    }
    expect(window.length).toBeGreaterThanOrEqual(60)
  })
})
