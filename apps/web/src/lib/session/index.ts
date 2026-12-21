import { type Session, type SessionUser, SessionUserSchema } from '@pawnly/core'
import { useSyncExternalStore } from 'react'
import { configureAuth } from '../api'
import { store } from '../store'

/**
 * Sessão da pessoa no aparelho (DA-20): o token opaco que a api devolveu,
 * guardado em `localStorage` com a validade e a conta.
 *
 * - `guest`: ninguém entrou; o progresso vive só no banco de convidado.
 * - `signedIn`: há token e ele ainda não venceu.
 * - `expired`: a sessão venceu ou foi encerrada pelo servidor (401). Só o
 *   token é apagado: a conta e o banco local dela ficam, com o que ainda não
 *   foi enviado, até a pessoa entrar de novo ou sair (N2).
 *
 * O resto do app usa `useSession()`, `getSession()`, `subscribeSession()` e
 * `currentOwner()`. O boot (`main.tsx`) reabre o store quando a sessão muda.
 * Entrar, sair e excluir a conta estão em `./account`.
 */

export interface SessionState {
  status: 'guest' | 'signedIn' | 'expired'
  user?: SessionUser
}

/** O dono do banco de convidado. */
export const GUEST_OWNER = 'guest'

export const SESSION_KEY = 'pawnly-session'

interface Stored {
  /** `null` depois que a sessão venceu: sobra só de quem é o banco local. */
  token: string | null
  expiresAt: string
  user: SessionUser
}

const GUEST: SessionState = { status: 'guest' }

function readStored(): Stored | null {
  let raw: string | null
  try {
    raw = localStorage.getItem(SESSION_KEY)
  } catch {
    return null
  }
  if (raw === null) return null
  try {
    const parsed = JSON.parse(raw) as { token?: unknown; expiresAt?: unknown; user?: unknown }
    const user = SessionUserSchema.safeParse(parsed.user)
    if (!user.success || typeof parsed.expiresAt !== 'string') return null
    const token = typeof parsed.token === 'string' && parsed.token !== '' ? parsed.token : null
    return { token, expiresAt: parsed.expiresAt, user: user.data }
  } catch {
    return null
  }
}

function writeStored(value: Stored | null): void {
  try {
    if (value === null) localStorage.removeItem(SESSION_KEY)
    else localStorage.setItem(SESSION_KEY, JSON.stringify(value))
  } catch {
    // Sem localStorage a sessão vale só nesta aba, até fechar.
  }
}

function isLive(value: Stored): boolean {
  const expiresAt = Date.parse(value.expiresAt)
  return value.token !== null && Number.isFinite(expiresAt) && expiresAt > Date.now()
}

function stateOf(value: Stored | null): SessionState {
  if (value === null) return GUEST
  return { status: isLive(value) ? 'signedIn' : 'expired', user: value.user }
}

let stored: Stored | null = readStored()
let state: SessionState = stateOf(stored)
const listeners = new Set<() => void>()
let expiryTimer: ReturnType<typeof setTimeout> | null = null

/** O maior atraso que `setTimeout` aceita; além disso o vencimento é conferido de novo ao acordar. */
const MAX_TIMER_MS = 2_000_000_000

function scheduleExpiry(): void {
  if (expiryTimer !== null) clearTimeout(expiryTimer)
  expiryTimer = null
  if (stored === null || !isLive(stored)) return
  const wait = Date.parse(stored.expiresAt) - Date.now()
  expiryTimer = setTimeout(checkExpiry, Math.min(Math.max(wait, 0) + 500, MAX_TIMER_MS))
}

/** Troca o que está guardado e avisa quem escuta, só quando a sessão mudou de fato. */
function apply(next: Stored | null, persist: boolean): void {
  if (persist) writeStored(next)
  stored = next
  const previous = state
  const current = stateOf(next)
  scheduleExpiry()
  if (previous.status === current.status && previous.user?.id === current.user?.id) return
  state = current
  for (const listener of [...listeners]) listener()
}

export function getSession(): SessionState {
  return state
}

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** O dono do banco local desta sessão: `guest`, ou `u-<userId>` com conta (mesmo com a sessão vencida). */
export function currentOwner(): string {
  return state.user ? `u-${state.user.id}` : GUEST_OWNER
}

/** O token para o cabeçalho `Authorization`, ou `null` sem sessão válida. */
export function getToken(): string | null {
  return stored !== null && isLive(stored) ? stored.token : null
}

export function useSession(): SessionState {
  return useSyncExternalStore(subscribeSession, getSession, getSession)
}

/** Guarda a sessão que a api devolveu (cadastro, login ou Google). */
export function setSession(session: Session): void {
  apply({ token: session.token, expiresAt: session.expiresAt, user: session.user }, true)
}

/** A sessão venceu ou o servidor a recusou: apaga só o token. A conta e o banco local ficam. */
export function markExpired(): void {
  if (stored === null) return
  apply({ ...stored, token: null }, true)
}

/** Volta a ser convidado (sair, excluir a conta). Quem chama cuida do banco local. */
export function clearSession(): void {
  apply(null, true)
}

/** Relê o `localStorage`: outra aba entrou ou saiu, ou um teste começou. */
export function reloadSession(): void {
  apply(readStored(), false)
}

/** Confere se a validade passou (ao acordar a aba e no fim do prazo). */
export function checkExpiry(): void {
  if (stored !== null && stored.token !== null && !isLive(stored)) markExpired()
  else scheduleExpiry()
}

/**
 * Garante que o store está aberto no banco do dono da sessão. O boot reabre o
 * store a cada mudança de sessão; isto espera essa troca terminar e, se
 * ninguém a fez, faz. Quem vai ler ou gravar progresso logo depois de entrar
 * ou sair chama antes.
 */
export async function ensureStoreOwner(): Promise<void> {
  const owner = currentOwner()
  await store.reload()
  if (store.getStatus().owner !== owner) await store.open(owner)
}

let muted = 0

/**
 * Roda uma chamada em que um 401 não significa sessão vencida (a senha atual
 * errada ao trocar a senha, por exemplo). Quem chama trata o erro.
 */
export async function withoutSessionDrop<T>(run: () => Promise<T>): Promise<T> {
  muted++
  try {
    return await run()
  } finally {
    muted--
  }
}

configureAuth({
  getToken,
  onUnauthorized: () => {
    if (muted === 0) markExpired()
  },
})

scheduleExpiry()
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === null || event.key === SESSION_KEY) reloadSession()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkExpiry()
  })
}
