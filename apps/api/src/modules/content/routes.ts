import { toOpeningList, toTrailView } from '@pawnly/content'
import { ROUTES } from '@pawnly/core'
import type { FastifyInstance } from 'fastify'
import { AppError } from '../../plugins/errors'
import { defineRoute } from '../../plugins/routes'

/**
 * Conteúdo público: trilha, lições e aberturas, na ordem em que o conteúdo
 * foi escrito. Vem de `packages/content`, validado no boot e guardado em
 * memória (T-06); nada aqui toca no banco.
 */
export default async function contentRoutes(app: FastifyInstance): Promise<void> {
  const { content } = app.deps
  const trail = toTrailView(content)
  const openings = toOpeningList(content)
  const openingById = new Map(content.openings.map((opening) => [opening.id, opening]))

  defineRoute(app, ROUTES.contentTrail, async () => trail)

  defineRoute(app, ROUTES.contentLesson, async (request) => {
    const { id } = request.params
    const lesson = Object.hasOwn(content.lessons, id) ? content.lessons[id] : undefined
    if (!lesson) throw new AppError(404, 'not_found', 'lesson not found')
    return lesson
  })

  defineRoute(app, ROUTES.contentRoadmap, async () => {
    if (!content.roadmap) throw new AppError(404, 'not_found', 'roadmap not found')
    return content.roadmap
  })

  defineRoute(app, ROUTES.contentOpenings, async () => openings)

  defineRoute(app, ROUTES.contentOpening, async (request) => {
    const opening = openingById.get(request.params.id)
    if (!opening) throw new AppError(404, 'not_found', 'opening not found')
    return opening
  })
}
