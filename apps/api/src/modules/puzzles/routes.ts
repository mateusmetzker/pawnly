import { parseExclude, pickPuzzles, ROUTES } from '@pawnly/core'
import type { FastifyInstance } from 'fastify'
import { defineRoute } from '../../plugins/routes'

/**
 * Próximo lote de quebra-cabeças (PUZ-05). Público, com o limite de taxa das
 * rotas de conteúdo. O sorteio é do core (`pickPuzzles`): só entra item a até
 * 100 pontos do `rating`; os de `exclude` só voltam se faltar item novo na
 * janela. Os quebra-cabeças vêm de `packages/content`, validados no boot e
 * guardados em memória (T-06); nada aqui toca no banco.
 */
export default async function puzzlesRoutes(app: FastifyInstance): Promise<void> {
  const { content, random } = app.deps

  defineRoute(app, ROUTES.puzzlesNext, async (request) => {
    const { rating, count, exclude } = request.query
    return { puzzles: pickPuzzles(content.puzzles, { rating, count, exclude: parseExclude(exclude) }, random) }
  })
}
