import { type GameDoc, GameDocSchema, ROUTES } from '@pawnly/core'
import type { FastifyInstance } from 'fastify'
import type { Db } from '../../db'
import { AppError } from '../../plugins/errors'
import { defineRoute } from '../../plugins/routes'

async function readGame(db: Db, userId: string): Promise<GameDoc | null> {
  const { rows } = await db.query<{ doc: unknown }>('SELECT doc FROM game_docs WHERE user_id = $1', [userId])
  const parsed = GameDocSchema.safeParse(rows[0]?.doc)
  return parsed.success ? parsed.data : null
}

/**
 * A partida guardada da conta (DA-22): um documento por conta, e a cópia mais
 * nova vence. Um aparelho com cópia velha recebe de volta a que ficou.
 */
export default async function gameRoutes(app: FastifyInstance): Promise<void> {
  const { db } = app.deps

  const userIdOf = (user: { id: string } | null): string => {
    if (!user) throw new AppError(401, 'invalid_token', 'missing, invalid or expired token')
    return user.id
  }

  defineRoute(app, ROUTES.meGameGet, async (request) => ({ game: await readGame(db, userIdOf(request.user)) }))

  defineRoute(app, ROUTES.meGamePut, async (request) => {
    const userId = userIdOf(request.user)
    const doc = request.body
    // Grava só se for mais novo que o guardado; a comparação e a escrita são uma consulta só.
    const { rows } = await db.query(
      `INSERT INTO game_docs (user_id, doc, updated_at) VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (user_id) DO UPDATE SET doc = EXCLUDED.doc, updated_at = EXCLUDED.updated_at
       WHERE game_docs.updated_at < EXCLUDED.updated_at
       RETURNING user_id`,
      [userId, JSON.stringify(doc), doc.updatedAt],
    )
    if (rows.length > 0) return { game: doc, applied: true }
    const kept = await readGame(db, userId)
    if (!kept) throw new AppError(401, 'invalid_token', 'missing, invalid or expired token')
    return { game: kept, applied: false }
  })
}
