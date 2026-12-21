import type { SessionUser } from '@pawnly/core'
import { useSyncExternalStore } from 'react'

/**
 * Sessão da pessoa no aparelho.
 *
 * S1: todo mundo é convidado e nada aqui fala com a rede. O S6 é dono desta
 * pasta e entrega entrar, sair, sessão vencida e a troca do banco local por
 * dono. O que o resto do app usa, e que o S6 mantém:
 *
 * - `useSession()` e `getSession()`;
 * - `subscribeSession(listener)`;
 * - `currentOwner()`: o dono do banco local (`guest` ou `u-<userId>`). O boot
 *   (`main.tsx`) abre o store com ele e reabre quando a sessão muda;
 * - o token entra no cliente da api por `configureAuth` de `lib/api`.
 */

export interface SessionState {
  status: 'guest' | 'signedIn' | 'expired'
  user?: SessionUser
}

/** O dono do banco de convidado. */
export const GUEST_OWNER = 'guest'

const GUEST: SessionState = { status: 'guest' }

export function getSession(): SessionState {
  return GUEST
}

export function subscribeSession(_listener: () => void): () => void {
  return () => {}
}

/** O dono do banco local desta sessão: `guest`, ou `u-<userId>` com conta (mesmo com a sessão vencida). */
export function currentOwner(): string {
  return GUEST_OWNER
}

export function useSession(): SessionState {
  return useSyncExternalStore(subscribeSession, getSession, getSession)
}
