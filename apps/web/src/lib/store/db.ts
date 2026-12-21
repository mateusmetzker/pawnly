import type { PawnlyEvent, ProgressState } from '@pawnly/core'
import { deleteDB, type IDBPDatabase, openDB } from 'idb'

/**
 * O banco do aparelho: um por dono (`pawnly-guest` ou `pawnly-u-<userId>`),
 * com os eventos e os documentos. Nada de uma conta aparece para outra (N3).
 * Sem IndexedDB (ou com ele cheio), cai para memória e avisa.
 */

/** Um evento como fica guardado no aparelho. */
export type StoredEvent = PawnlyEvent & {
  /** 0: ainda não enviado; 1: o servidor já tem. */
  synced: 0 | 1
  /** Código da recusa do servidor. Evento recusado não é reenviado nem entra no snapshot. */
  rejected?: string
}

/** O resultado de um sync, gravado de uma vez só. */
export interface SyncApply {
  accepted: readonly string[]
  rejected: readonly { id: string; code: string }[]
  /** O estado recalculado pelo servidor, que passa a ser o estado base. */
  state: ProgressState
}

export const KV_BASE_STATE = 'baseState'
export const KV_GAME_DOC = 'gameDoc'

export interface OwnerDb {
  /** `false` quando o banco é só memória e nada sobrevive ao fechar a aba. */
  readonly persistent: boolean
  allEvents(): Promise<StoredEvent[]>
  /** Grava o evento. Só resolve depois do commit. */
  putEvent(event: StoredEvent): Promise<void>
  /** Grava vários eventos numa transação; os que já existem (mesmo id) ficam como estão. */
  addEvents(events: readonly StoredEvent[]): Promise<void>
  /** Apaga todos os eventos. */
  clearEvents(): Promise<void>
  kvGet<T>(key: string): Promise<T | undefined>
  kvSet(key: string, value: unknown): Promise<void>
  /** Marca os aceitos como enviados, os recusados como recusados e troca o estado base: uma transação só (N2). */
  applySync(result: SyncApply): Promise<void>
  close(): void
}

export function dbName(owner: string): string {
  return `pawnly-${owner}`
}

const EVENTS = 'events'
const KV = 'kv'

class IdbOwnerDb implements OwnerDb {
  readonly persistent = true
  private readonly db: IDBPDatabase

  constructor(db: IDBPDatabase) {
    this.db = db
  }

  allEvents(): Promise<StoredEvent[]> {
    return this.db.getAll(EVENTS) as Promise<StoredEvent[]>
  }

  async putEvent(event: StoredEvent): Promise<void> {
    const tx = this.db.transaction(EVENTS, 'readwrite')
    await tx.store.put(event)
    await tx.done
  }

  async addEvents(events: readonly StoredEvent[]): Promise<void> {
    const tx = this.db.transaction(EVENTS, 'readwrite')
    for (const event of events) {
      if ((await tx.store.getKey(event.id)) === undefined) await tx.store.put(event)
    }
    await tx.done
  }

  async clearEvents(): Promise<void> {
    const tx = this.db.transaction(EVENTS, 'readwrite')
    await tx.store.clear()
    await tx.done
  }

  kvGet<T>(key: string): Promise<T | undefined> {
    return this.db.get(KV, key) as Promise<T | undefined>
  }

  async kvSet(key: string, value: unknown): Promise<void> {
    const tx = this.db.transaction(KV, 'readwrite')
    await tx.store.put(value, key)
    await tx.done
  }

  async applySync(result: SyncApply): Promise<void> {
    const tx = this.db.transaction([EVENTS, KV], 'readwrite')
    const events = tx.objectStore(EVENTS)
    for (const id of result.accepted) {
      const event = (await events.get(id)) as StoredEvent | undefined
      if (event) await events.put({ ...event, synced: 1 })
    }
    for (const { id, code } of result.rejected) {
      const event = (await events.get(id)) as StoredEvent | undefined
      if (event) await events.put({ ...event, rejected: code })
    }
    await tx.objectStore(KV).put(result.state, KV_BASE_STATE)
    await tx.done
  }

  close(): void {
    this.db.close()
  }
}

/** O mesmo contrato, em memória: para quando o navegador não deixa guardar. */
export class MemoryOwnerDb implements OwnerDb {
  readonly persistent = false
  private events = new Map<string, StoredEvent>()
  private kv = new Map<string, unknown>()

  async allEvents(): Promise<StoredEvent[]> {
    return [...this.events.values()]
  }

  async putEvent(event: StoredEvent): Promise<void> {
    this.events.set(event.id, event)
  }

  async addEvents(events: readonly StoredEvent[]): Promise<void> {
    for (const event of events) if (!this.events.has(event.id)) this.events.set(event.id, event)
  }

  async clearEvents(): Promise<void> {
    this.events.clear()
  }

  async kvGet<T>(key: string): Promise<T | undefined> {
    return this.kv.get(key) as T | undefined
  }

  async kvSet(key: string, value: unknown): Promise<void> {
    this.kv.set(key, value)
  }

  async applySync(result: SyncApply): Promise<void> {
    for (const id of result.accepted) {
      const event = this.events.get(id)
      if (event) this.events.set(id, { ...event, synced: 1 })
    }
    for (const { id, code } of result.rejected) {
      const event = this.events.get(id)
      if (event) this.events.set(id, { ...event, rejected: code })
    }
    this.kv.set(KV_BASE_STATE, result.state)
  }

  close(): void {}
}

/** Abre o banco do dono. Se o IndexedDB não estiver disponível, devolve um banco em memória. */
export async function openOwnerDb(owner: string): Promise<OwnerDb> {
  if (typeof indexedDB === 'undefined') return new MemoryOwnerDb()
  try {
    const db = await openDB(dbName(owner), 1, {
      upgrade(database) {
        const events = database.createObjectStore(EVENTS, { keyPath: 'id' })
        events.createIndex('synced', 'synced')
        database.createObjectStore(KV)
      },
    })
    return new IdbOwnerDb(db)
  } catch {
    return new MemoryOwnerDb()
  }
}

/** Apaga o banco de um dono (sair da conta, excluir a conta). */
export async function deleteOwnerDb(owner: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  await deleteDB(dbName(owner))
}
