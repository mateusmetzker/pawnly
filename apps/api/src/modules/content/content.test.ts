import { loadContent } from '@pawnly/content'
import {
  ErrorBodySchema,
  LessonSchema,
  OpeningListSchema,
  OpeningSchema,
  RoadmapSchema,
  TrailViewSchema,
} from '@pawnly/core'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chaveDaFala } from '../../../../../packages/content/scripts/voz'
import type { Db } from '../../db'
import { fixtureContent, migratedDb, startTestApp } from '../../test/harness'

describe('conteúdo em /v1/content', () => {
  let db: Db
  let app: FastifyInstance
  const content = fixtureContent()

  beforeAll(async () => {
    db = await migratedDb()
    app = await startTestApp({ db, content })
  })

  afterAll(async () => {
    await app.close()
    await db.close()
  })

  it('RGM-01 sem roteiro no conteúdo a rota responde 404', async () => {
    expect((await app.inject({ method: 'GET', url: '/v1/content/roadmap' })).statusCode).toBe(404)
  })

  it('LES-02 a trilha vem na ordem do conteúdo, com título, minutos, ícone e a contagem de passos de cada lição', async () => {
    const response = await app.inject({ method: 'GET', url: '/v1/content/trail' })

    expect(response.statusCode).toBe(200)
    expect(TrailViewSchema.parse(response.json())).toEqual({
      levels: [
        {
          id: 'iniciante',
          title: 'Iniciante',
          lessons: [
            { id: 'torre-anda', title: 'A torre', minutes: 3, icon: 'rook', steps: 3 },
            { id: 'bispo-anda', title: 'O bispo', minutes: 4, icon: 'bishop', steps: 1 },
          ],
        },
        {
          id: 'intermediario',
          title: 'Intermediário',
          lessons: [{ id: 'dama-anda', title: 'A dama', minutes: 5, icon: 'queen', steps: 1 }],
        },
        { id: 'avancado', title: 'Avançado', lessons: [] },
      ],
    })
  })

  it('LES-02 a lição vem com a posição, a instrução, os lances esperados, a dica e a frase de acerto de cada passo', async () => {
    const response = await app.inject({ method: 'GET', url: '/v1/content/lessons/torre-anda' })

    expect(response.statusCode).toBe(200)
    const lesson = LessonSchema.parse(response.json())
    expect(lesson.title).toBe('A torre')
    expect(lesson.steps).toHaveLength(3)
    expect(lesson.steps[1]).toEqual({
      fen: 'R3k3/8/8/8/8/8/8/4K3 w - - 0 1',
      instruction: 'Agora pela fileira: leve a torre de a8 para d8.',
      expected: ['a8d8'],
      hint: 'Ande para o lado, pela fileira 8.',
      success: 'Boa, a torre também anda de lado.',
    })
    // O que sai é o que o conteúdo tem, sem campo a mais nem a menos.
    expect(lesson).toEqual(content.lessons['torre-anda'])
  })

  it('LES-02 lição que não existe responde 404 not_found', async () => {
    const response = await app.inject({ method: 'GET', url: '/v1/content/lessons/nao-existe' })

    expect(response.statusCode).toBe(404)
    expect(ErrorBodySchema.parse(response.json()).error.code).toBe('not_found')
  })

  it.each(['com.ponto', 'com espaço', 'a'.repeat(65)])(
    'LES-02 id de lição fora do formato (%s) responde 400 validation_error',
    async (id) => {
      const response = await app.inject({ method: 'GET', url: `/v1/content/lessons/${encodeURIComponent(id)}` })

      expect(response.statusCode).toBe(400)
      expect(ErrorBodySchema.parse(response.json()).error.code).toBe('validation_error')
    },
  )

  it('API-01 a lista de aberturas vem na ordem do conteúdo, com cor, nível e os nomes das variações', async () => {
    const response = await app.inject({ method: 'GET', url: '/v1/content/openings' })

    expect(response.statusCode).toBe(200)
    expect(OpeningListSchema.parse(response.json())).toEqual({
      openings: [
        {
          id: 'italiana',
          name: 'Abertura Italiana',
          color: 'white',
          level: 'Iniciante',
          variations: [
            { id: 'giuoco-piano', name: 'Giuoco Piano' },
            { id: 'dois-cavalos', name: 'Dois Cavalos' },
          ],
        },
        {
          id: 'siciliana',
          name: 'Defesa Siciliana',
          color: 'black',
          level: 'Intermediário',
          variations: [{ id: 'najdorf', name: 'Najdorf' }],
        },
      ],
    })
  })

  it('API-01 a abertura vem inteira: cada lance da linha com a explicação do mesmo nó', async () => {
    const response = await app.inject({ method: 'GET', url: '/v1/content/openings/siciliana' })

    expect(response.statusCode).toBe(200)
    const opening = OpeningSchema.parse(response.json())
    expect(opening).toEqual(content.openings[1])
    expect(opening.variations[0]?.line[1]).toEqual({
      san: 'c5',
      why: 'O peão vai a c5 e ataca d4 pelo flanco.',
      voz: chaveDaFala('O peão vai a c5 e ataca d4 pelo flanco.'),
    })
  })

  it('AB-10 a abertura sai com a voz de cada lance e a aula de cada variação, e id desconhecido é 404', async () => {
    const found = await app.inject({ method: 'GET', url: '/v1/content/openings/italiana' })
    expect(found.statusCode).toBe(200)
    for (const variation of found.json().variations) {
      expect(variation.aula.abre.voz).toBe(chaveDaFala(variation.aula.abre.texto))
      expect(variation.aula.ideias.length).toBe(variation.keyIdeas.length)
      for (const node of variation.line) expect(node.voz).toBe(chaveDaFala(node.why))
    }
    expect((await app.inject({ method: 'GET', url: '/v1/content/openings/nao-existe' })).statusCode).toBe(404)
  })

  it('API-01 abertura que não existe responde 404 not_found', async () => {
    const response = await app.inject({ method: 'GET', url: '/v1/content/openings/nao-existe' })

    expect(response.statusCode).toBe(404)
    expect(ErrorBodySchema.parse(response.json()).error.code).toBe('not_found')
  })

  it('API-01 o conteúdo não depende do banco: responde com o banco fora do ar', async () => {
    const down: Db = {
      ...db,
      query: async () => {
        throw new Error('banco fora do ar')
      },
    }
    const offline = await startTestApp({ db: down, content })

    const response = await offline.inject({ method: 'GET', url: '/v1/content/trail' })

    expect(response.statusCode).toBe(200)
    await offline.close()
  })
})

describe('conteúdo real do repositório', () => {
  let db: Db
  let app: FastifyInstance
  const content = loadContent()

  beforeAll(async () => {
    db = await migratedDb()
    app = await startTestApp({ db, content })
  })

  afterAll(async () => {
    await app.close()
    await db.close()
  })

  it('LES-02 a api sobe com o conteúdo real e serve cada lição da trilha com os seus passos', async () => {
    const trail = TrailViewSchema.parse((await app.inject({ method: 'GET', url: '/v1/content/trail' })).json())
    const lessons = trail.levels.flatMap((level) => level.lessons)
    expect(lessons.length).toBeGreaterThanOrEqual(2)

    for (const item of lessons) {
      const response = await app.inject({ method: 'GET', url: `/v1/content/lessons/${item.id}` })
      expect(response.statusCode).toBe(200)
      const lesson = LessonSchema.parse(response.json())
      expect(lesson.id).toBe(item.id)
      expect(lesson.title).toBe(item.title)
      expect(lesson.steps).toHaveLength(item.steps)
      for (const step of lesson.steps) {
        expect(step.instruction.length).toBeGreaterThan(0)
        expect(step.expected.length).toBeGreaterThan(0)
      }
    }
  })

  it('RGM-01 a api serve o roteiro do conteúdo', async () => {
    const response = await app.inject({ method: 'GET', url: '/v1/content/roadmap' })
    expect(response.statusCode).toBe(200)
    expect(RoadmapSchema.parse(response.json())).toEqual(content.roadmap)
  })
})
