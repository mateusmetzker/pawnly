import { emptyThrottle, type LoginGate, loginGate, registerFailure, type Throttle } from '@pawnly/core'
import type { Db } from '../../db'
import { sha256 } from './sessions'

/**
 * Onde o bloqueio de login (AUTH-07) fica guardado. A regra é do core
 * (`loginGate`, `registerFailure`); aqui o estado de cada chave é decidido e
 * gravado numa transação. A chave é o SHA-256 de e-mail mais IP: nenhum dos dois é guardado.
 */

/** Linha parada há mais de 24 horas é apagada (DA-09). */
export const THROTTLE_KEPT_MS = 24 * 60 * 60 * 1000

export function throttleKey(email: string, ip: string): string {
  return sha256(`${email}\n${ip}`)
}

interface Row {
  failures: string
  blocked_until: Date | null
}

function fromRow(row: Row | undefined): Throttle {
  if (!row) return emptyThrottle()
  const failures = (JSON.parse(row.failures) as string[]).map((at) => Date.parse(at))
  return { failures, blockedUntil: row.blocked_until ? row.blocked_until.getTime() : null }
}

/**
 * Pede a vez de conferir uma senha (AUTH-07). Barrada a chave, nada muda.
 * Liberada, a tentativa já conta como falha antes de a senha ser conferida
 * (o login certo apaga depois): senão, pedidos ao mesmo tempo passariam todos
 * pelo bloqueio antes de a primeira falha ser gravada. A linha fica travada
 * desde o INSERT até o fim da transação, então um pedido por vez decide.
 */
export async function takeAttempt(db: Db, key: string, now: Date): Promise<LoginGate> {
  return db.transaction(async (tx) => {
    // O DO UPDATE que não muda nada trava a linha que já existe: ninguém a apaga até o fim.
    await tx.query(
      `INSERT INTO login_throttle (key_hash, failures, blocked_until, updated_at)
       VALUES ($1, '{}', NULL, $2) ON CONFLICT (key_hash) DO UPDATE SET updated_at = login_throttle.updated_at`,
      [key, now.toISOString()],
    )
    const { rows } = await tx.query<Row>(
      'SELECT array_to_json(failures)::text AS failures, blocked_until FROM login_throttle WHERE key_hash = $1',
      [key],
    )
    const current = fromRow(rows[0])
    const gate = loginGate(current, now.getTime())
    if (!gate.allowed) return gate
    const next = registerFailure(current, now.getTime())
    // O array vai como texto: os dois drivers (pg e PGlite) tratam array JS de jeitos diferentes.
    const failures = `{${next.failures.map((at) => `"${new Date(at).toISOString()}"`).join(',')}}`
    await tx.query(
      'UPDATE login_throttle SET failures = $2::text::timestamptz[], blocked_until = $3, updated_at = $4 WHERE key_hash = $1',
      [key, failures, next.blockedUntil === null ? null : new Date(next.blockedUntil).toISOString(), now.toISOString()],
    )
    return gate
  })
}

/** Login certo zera as falhas da chave. */
export async function clearThrottle(db: Db, key: string): Promise<void> {
  await db.query('DELETE FROM login_throttle WHERE key_hash = $1', [key])
}

export async function deleteIdleThrottles(db: Db, now: Date): Promise<void> {
  await db.query('DELETE FROM login_throttle WHERE updated_at < $1', [
    new Date(now.getTime() - THROTTLE_KEPT_MS).toISOString(),
  ])
}
