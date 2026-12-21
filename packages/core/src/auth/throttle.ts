/**
 * Bloqueio de tentativas de login (AUTH-07): a 11ª falha em 15 minutos
 * bloqueia a chave (e-mail mais IP) por 15 minutos.
 *
 * STUB do S1: nunca bloqueia. O S6 é dono desta pasta e entrega a regra;
 * estes tipos não fazem parte do contrato congelado.
 */
export interface Throttle {
  /** Instantes (ms) das falhas recentes. */
  failures: number[]
  /** Bloqueado até este instante (ms), ou `null`. */
  blockedUntil: number | null
}

export const MAX_FAILURES = 10
export const FAILURE_WINDOW_MS = 15 * 60_000
export const BLOCK_MS = 15 * 60_000

export function emptyThrottle(): Throttle {
  return { failures: [], blockedUntil: null }
}

export type LoginGate = { allowed: true } | { allowed: false; retryAfterSec: number }

export function loginGate(_throttle: Throttle, _now: number): LoginGate {
  return { allowed: true }
}

export function registerFailure(throttle: Throttle, _now: number): Throttle {
  return throttle
}
