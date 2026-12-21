import { ROUTES } from '@pawnly/core'
import type { FastifyInstance } from 'fastify'
import { AppError } from '../../plugins/errors'
import { defineRoute } from '../../plugins/routes'
import { hashPassword, verifyPassword } from '../auth/passwords'
import { noContent } from '../auth/reply'
import { bearerToken, endUserSessions } from '../auth/sessions'

/**
 * A conta da sessão: dados, senha e exclusão (AUTH-05, AUTH-06). Toda
 * consulta leva o `userId` que a guarda tirou do token; nenhuma rota recebe
 * id de conta do pedido (N3).
 */
export default async function accountRoutes(app: FastifyInstance): Promise<void> {
  const { db } = app.deps

  /** O id da conta da sessão. A guarda já recusou o pedido sem sessão; isto só fecha o tipo. */
  const userIdOf = (user: { id: string } | null): string => {
    if (!user) throw new AppError(401, 'invalid_token', 'missing, invalid or expired token')
    return user.id
  }

  defineRoute(app, ROUTES.me, async (request) => {
    const userId = userIdOf(request.user)
    const { rows } = await db.query<{
      id: string
      email: string
      created_at: Date
      has_password: boolean
      google: boolean
    }>(
      `SELECT u.id, u.email, u.created_at, (u.password_hash IS NOT NULL) AS has_password,
              EXISTS (SELECT 1 FROM identities i WHERE i.user_id = u.id AND i.provider = 'google') AS google
       FROM users u WHERE u.id = $1`,
      [userId],
    )
    const user = rows[0]
    if (!user) throw new AppError(401, 'invalid_token', 'missing, invalid or expired token')
    return {
      user: {
        id: user.id,
        email: user.email,
        createdAt: user.created_at.toISOString(),
        hasPassword: user.has_password,
        google: user.google,
      },
    }
  })

  defineRoute(app, ROUTES.mePassword, async (request, reply) => {
    const userId = userIdOf(request.user)
    const { rows } = await db.query<{ password_hash: string | null }>('SELECT password_hash FROM users WHERE id = $1', [
      userId,
    ])
    const user = rows[0]
    if (!user) throw new AppError(401, 'invalid_token', 'missing, invalid or expired token')
    // Conta que já tem senha prova que a conhece; conta só do Google define a primeira sem isso (DA-10).
    if (user.password_hash !== null) {
      const current = request.body.currentPassword
      if (current === undefined || !(await verifyPassword(user.password_hash, current))) {
        throw new AppError(401, 'invalid_credentials', 'the current password does not match')
      }
    }
    const passwordHash = await hashPassword(request.body.password)
    await db.transaction(async (tx) => {
      await tx.query('UPDATE users SET password_hash = $2 WHERE id = $1', [userId, passwordHash])
      await endUserSessions(tx, userId, bearerToken(request))
    })
    return noContent(reply)
  })

  defineRoute(app, ROUTES.meDelete, async (request, reply) => {
    // Uma consulta só: a cascata leva eventos, sessões, identidades e a partida (AUTH-06, T-13).
    await db.query('DELETE FROM users WHERE id = $1', [userIdOf(request.user)])
    return noContent(reply)
  })
}
