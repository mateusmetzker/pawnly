import { emptyThrottle, registerFailure, type Throttle } from '@pawnly/core'
import type { Db } from '../../db'
import { sha256 } from './sessions'

/**
 * Onde o bloqueio de login (AUTH-07) fica guardado. A regra é do core
 * (`loginGate`, `registerFailure`); aqui só se lê e grava o estado de cada
 * chave. A chave é o SHA-256 de e-mail mais IP: nenhum dos dois é guardado.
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

const SELECT = 'SELECT array_to_json(failures)::text AS failures, blocked_until FROM login_throttle WHERE key_hash = $1'

function fromRow(row: Row | undefined): Throttle {
  if (!row) return emptyThrottle()
  const failures = (JSON.parse(row.failures) as string[]).map((at) => Date.parse(at))
  return { failures, blockedUntil: row.blocked_until ? row.blocked_until.getTime() : null }
}

export async function readThrottle(db: Db, key: string): Promise<Throttle> {
  const { rows } = await db.query<Row>(SELECT, [key])
  return fromRow(rows[0])
}

/** Registra uma falha da chave e devolve o estado novo. A linha fica travada: duas falhas ao mesmo tempo contam as duas. */
export async function recordFailure(db: Db, key: string, now: Date): Promise<Throttle> {
  return db.transaction(async (tx) => {
    await tx.query(
      `INSERT INTO login_throttle (key_hash, failures, blocked_until, updated_at)
       VALUES ($1, '{}', NULL, $2) ON CONFLICT (key_hash) DO NOTHING`,
      [key, now.toISOString()],
    )
    const { rows } = await tx.query<Row>(`${SELECT} FOR UPDATE`, [key])
    const next = registerFailure(fromRow(rows[0]), now.getTime())
    // O array vai como texto: os dois drivers (pg e PGlite) tratam array JS de jeitos diferentes.
    const failures = `{${next.failures.map((at) => `"${new Date(at).toISOString()}"`).join(',')}}`
    await tx.query(
      'UPDATE login_throttle SET failures = $2::text::timestamptz[], blocked_until = $3, updated_at = $4 WHERE key_hash = $1',
      [key, failures, next.blockedUntil === null ? null : new Date(next.blockedUntil).toISOString(), now.toISOString()],
    )
    return next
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
