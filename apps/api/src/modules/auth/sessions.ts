import { createHash, randomBytes } from 'node:crypto'
import type { Session, SessionUser } from '@pawnly/core'
import type { FastifyRequest } from 'fastify'
import type { Db } from '../../db'

/**
 * Sessões (T-04, DA-20): token opaco de 256 bits em base64url, guardado só
 * como SHA-256, válido por 30 dias fixos, sem renovar.
 */
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000
const TOKEN_BYTES = 32

/** O que vai para o banco no lugar de um segredo (token de sessão, `state`, código de uso único). */
export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

/** Um segredo novo de 256 bits. Vem sempre do gerador do sistema, nunca do `random` injetado. */
export function newSecret(): string {
  return randomBytes(TOKEN_BYTES).toString('base64url')
}

/** O token do cabeçalho `Authorization: Bearer <token>`, ou `null`. */
export function bearerToken(request: FastifyRequest): string | null {
  const header = request.headers.authorization
  if (typeof header !== 'string') return null
  const match = /^Bearer +([A-Za-z0-9._~+/=-]{1,512})$/i.exec(header.trim())
  return match ? (match[1] as string) : null
}

/** Abre uma sessão para a conta e devolve o token, que só existe nesta resposta. */
export async function createSession(db: Db, user: SessionUser, now: Date): Promise<Session> {
  const token = newSecret()
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS)
  await db.query('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES ($1, $2, $3, $4)', [
    sha256(token),
    user.id,
    now.toISOString(),
    expiresAt.toISOString(),
  ])
  return { token, expiresAt: expiresAt.toISOString(), user: { id: user.id, email: user.email } }
}

/** A conta dona do token, se a sessão existe e ainda não venceu. */
export async function findSessionUser(db: Db, token: string, now: Date): Promise<{ id: string } | null> {
  const { rows } = await db.query<{ user_id: string }>(
    'SELECT user_id FROM sessions WHERE token_hash = $1 AND expires_at > $2',
    [sha256(token), now.toISOString()],
  )
  const row = rows[0]
  return row ? { id: row.user_id } : null
}

/** Encerra a sessão do token, e só ela: a consulta leva a conta junto (N3). */
export async function endSession(db: Db, userId: string, token: string): Promise<void> {
  await db.query('DELETE FROM sessions WHERE user_id = $1 AND token_hash = $2', [userId, sha256(token)])
}

/** Encerra as sessões da conta; com `keepToken`, todas menos a dele. */
export async function endUserSessions(db: Db, userId: string, keepToken?: string | null): Promise<void> {
  if (keepToken) {
    await db.query('DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2', [userId, sha256(keepToken)])
  } else {
    await db.query('DELETE FROM sessions WHERE user_id = $1', [userId])
  }
}

export async function deleteExpiredSessions(db: Db, now: Date): Promise<void> {
  await db.query('DELETE FROM sessions WHERE expires_at <= $1', [now.toISOString()])
}
