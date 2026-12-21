/**
 * Bloqueio de tentativas de login (AUTH-07): mais de 10 falhas em 15 minutos
 * bloqueiam a chave (e-mail mais IP) por 15 minutos.
 *
 * A regra é pura: o relógio entra por parâmetro, em milissegundos. A api
 * guarda um `Throttle` por chave e, numa transação só, chama `loginGate` e
 * `registerFailure` antes de conferir a senha: a tentativa conta como falha até
 * a senha se provar certa. Login certo volta para `emptyThrottle()`.
 */
export interface Throttle {
  /** Instantes (ms) das falhas recentes. */
  failures: number[]
  /** Bloqueado até este instante (ms), ou `null`. */
  blockedUntil: number | null
}

/** Quantas falhas cabem na janela sem bloquear. A seguinte bloqueia. */
export const MAX_FAILURES = 10
export const FAILURE_WINDOW_MS = 15 * 60_000
export const BLOCK_MS = 15 * 60_000

export function emptyThrottle(): Throttle {
  return { failures: [], blockedUntil: null }
}

export type LoginGate = { allowed: true } | { allowed: false; retryAfterSec: number }

/** Diz se a chave pode tentar entrar agora. Bloqueada, devolve em quantos segundos o bloqueio acaba. */
export function loginGate(throttle: Throttle, now: number): LoginGate {
  if (throttle.blockedUntil !== null && now < throttle.blockedUntil) {
    return { allowed: false, retryAfterSec: Math.ceil((throttle.blockedUntil - now) / 1000) }
  }
  return { allowed: true }
}

/**
 * Registra uma falha de login em `now`. A falha que passa de `MAX_FAILURES`
 * dentro da janela bloqueia a chave por `BLOCK_MS`. Com a chave já bloqueada
 * nada muda: tentar de novo não estende o bloqueio.
 */
export function registerFailure(throttle: Throttle, now: number): Throttle {
  if (!loginGate(throttle, now).allowed) return throttle
  // Só sai da conta a falha velha demais. Duas falhas quase juntas podem chegar fora de ordem, e as duas contam.
  const recent = throttle.failures.filter((at) => now - at < FAILURE_WINDOW_MS)
  const failures = [...recent, now]
  if (failures.length > MAX_FAILURES) return { failures: [], blockedUntil: now + BLOCK_MS }
  return { failures, blockedUntil: null }
}
