/**
 * Motor de sync: envia os eventos pendentes e troca o estado base pelo que o
 * servidor recalculou (PRG-05, PRG-06).
 *
 * S1: `NoSync`. Convidado nunca envia nada, e o progresso vive só no aparelho.
 * O S6 é dono desta pasta e troca `syncEngine` pelo motor de verdade, que
 * escuta `store.onAppend` e usa `store.listPending` e `store.applySync`. O
 * boot (`main.tsx`) chama `syncEngine.start()`; o store não importa esta pasta.
 */

export type SyncStatus = 'disabled' | 'idle' | 'syncing' | 'offline' | 'error'

export interface SyncEngine {
  start(): void
  stop(): void
  /** Pede um envio assim que der. */
  requestSync(): void
  readonly status: SyncStatus
  subscribe(listener: () => void): () => void
}

export class NoSync implements SyncEngine {
  readonly status: SyncStatus = 'disabled'
  start(): void {}
  stop(): void {}
  requestSync(): void {}
  subscribe(_listener: () => void): () => void {
    return () => {}
  }
}

export const syncEngine: SyncEngine = new NoSync()
