import {
  buildSnapshot,
  type Celebration,
  celebrations as celebrationsOf,
  EMPTY_TRAIL,
  type EventKind,
  type EventPayload,
  emptyProgressState,
  foldEvents,
  type GameDoc,
  GameDocSchema,
  localDateOf,
  msUntilNextLocalDay,
  newEvent,
  type OpeningList,
  type PawnlyEvent,
  type ProgressState,
  ProgressStateSchema,
  type Rng,
  type Snapshot,
  type TrailView,
} from '@pawnly/core'
import {
  deleteOwnerDb,
  KV_BASE_STATE,
  KV_GAME_DOC,
  MemoryOwnerDb,
  type OwnerDb,
  type StoredEvent,
  type SyncApply,
} from './db'

/**
 * O store local: grava primeiro no aparelho e mantém o snapshot das telas.
 *
 * Todo progresso é um evento gravado no IndexedDB antes de a tela contar a
 * atividade (N2). O snapshot é derivado: para convidado,
 * `buildSnapshot(foldEvents(todos os eventos))`; para conta,
 * `buildSnapshot(foldEvents(pendentes, estado base do servidor))`.
 */

export interface AppendResult {
  /** O snapshot depois do evento. */
  snapshot: Snapshot
  /** O snapshot de antes. */
  previous: Snapshot
  /** O que comemorar (MAS-06). */
  celebrations: Celebration[]
}

/** De onde o store tira a trilha e as aberturas para montar o snapshot. */
export interface ContentSource {
  trail(): TrailView | undefined
  openings(): OpeningList | undefined
  subscribe(listener: () => void): () => void
}

export interface StoreDeps {
  /** O relógio do aparelho. */
  clock: () => Date
  /** O fuso do aparelho. */
  tz: () => string
  random: Rng
  content: ContentSource
  /** Abre o banco de um dono. Trocado nos testes para simular navegador sem IndexedDB. */
  openDb: (owner: string) => Promise<OwnerDb>
}

export interface StoreStatus {
  /** O banco do dono atual já foi lido. */
  ready: boolean
  /** `false`: o navegador não está guardando o progresso (banco só em memória). */
  persistent: boolean
  owner: string
  /** Eventos ainda não enviados ao servidor. Para convidado, é o total de eventos. */
  pending: number
}

const GUEST = 'guest'
const CHANNEL = 'pawnly-store'

/** O evento como o contrato define, sem as marcas que só existem no aparelho. */
function toEvent({ synced: _synced, rejected: _rejected, ...event }: StoredEvent): PawnlyEvent {
  return event as PawnlyEvent
}

export class ProgressStore {
  private readonly deps: StoreDeps
  private owner = GUEST
  private db: OwnerDb | null = null
  private opening: Promise<void> = Promise.resolve()
  private records: StoredEvent[] = []
  private baseState: ProgressState | null = null
  private snapshot: Snapshot
  private status: StoreStatus = { ready: false, persistent: true, owner: GUEST, pending: 0 }
  private celebration: Celebration | null = null
  private readonly listeners = new Set<() => void>()
  private readonly appendListeners = new Set<(event: PawnlyEvent) => void>()
  private channel: BroadcastChannel | null = null
  private dayTimer: ReturnType<typeof setTimeout> | null = null
  private started = false

  constructor(deps: StoreDeps) {
    this.deps = deps
    this.snapshot = this.compute()
    // Trilha ou aberturas chegaram (ou mudaram): o snapshot depende delas.
    deps.content.subscribe(() => this.refresh())
  }

  // ---- leitura ----

  /** Para `useSyncExternalStore`: a mesma referência enquanto nada muda. */
  readonly getSnapshot = (): Snapshot => this.snapshot
  readonly getStatus = (): StoreStatus => this.status
  readonly getCelebration = (): Celebration | null => this.celebration

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** Avisa a cada evento gravado. O motor de sync (S6) escuta aqui. */
  onAppend(listener: (event: PawnlyEvent) => void): () => void {
    this.appendListeners.add(listener)
    return () => this.appendListeners.delete(listener)
  }

  // ---- ciclo de vida ----

  /**
   * Liga o store à página: relê "hoje" quando a aba volta a ficar visível e na
   * virada do dia local, e acompanha as outras abas. Chamado uma vez no boot.
   */
  start(): void {
    if (this.started) return
    this.started = true
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') this.refresh()
      })
    }
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(CHANNEL)
      this.channel.onmessage = (message: MessageEvent<{ owner?: string }>) => {
        if (message.data?.owner === this.owner) void this.reload()
      }
    }
    this.scheduleDayChange()
  }

  /** Abre o banco do dono (`guest` ou `u-<userId>`) e passa a mostrar o progresso dele. */
  open(owner: string = GUEST): Promise<void> {
    const run = async () => {
      this.db?.close()
      this.db = null
      this.owner = owner
      this.records = []
      this.baseState = null
      this.celebration = null
      this.status = { ready: false, persistent: true, owner, pending: 0 }
      const db = await this.deps.openDb(owner)
      this.db = db
      await this.readAll()
    }
    this.opening = this.opening.then(run, run)
    return this.opening
  }

  /** Relê o banco do dono atual (outra aba gravou). */
  reload(): Promise<void> {
    const run = async () => {
      if (this.db) await this.readAll()
    }
    this.opening = this.opening.then(run, run)
    return this.opening
  }

  /** Recalcula "hoje" e o snapshot. */
  refresh(): void {
    this.setSnapshot(this.compute())
    this.scheduleDayChange()
  }

  // ---- escrita ----

  /**
   * Registra uma atividade. Só resolve depois do commit no banco do aparelho;
   * a tela conta a atividade com o snapshot que volta daqui.
   */
  async appendEvent<K extends EventKind>(kind: K, payload: EventPayload<K>): Promise<AppendResult> {
    await this.opening
    const db = this.requireDb()
    const event = newEvent(kind, payload, {
      now: this.deps.clock(),
      tz: this.deps.tz(),
      random: this.deps.random,
    }) as PawnlyEvent
    const record: StoredEvent = { ...event, synced: 0 }
    try {
      await db.putEvent(record)
    } catch {
      // Banco cheio ou bloqueado: segue em memória e a casca avisa que nada está sendo guardado.
      await this.fallBackToMemory(record)
    }
    this.records = [...this.records, record]

    const previous = this.snapshot
    const snapshot = this.compute()
    const found = celebrationsOf(previous, snapshot)
    if (found.length > 0) this.celebration = found[found.length - 1] as Celebration
    this.setSnapshot(snapshot)

    this.channel?.postMessage({ owner: this.owner })
    for (const listener of [...this.appendListeners]) listener(event)
    if (this.records.length === 1) void this.askToPersist()
    return { snapshot, previous, celebrations: found }
  }

  /** Fecha a comemoração que a casca está mostrando. */
  dismissCelebration(): void {
    if (this.celebration === null) return
    this.celebration = null
    this.notify()
  }

  // ---- documentos do dono atual ----

  readonly kv = {
    get: async <T>(key: string): Promise<T | undefined> => {
      await this.opening
      return this.requireDb().kvGet<T>(key)
    },
    set: async (key: string, value: unknown): Promise<void> => {
      await this.opening
      await this.requireDb().kvSet(key, value)
    },
  }

  /** A partida contra o computador (PLY-08). Documento que não bate com o contrato é descartado. */
  readonly gameDoc = {
    load: async (): Promise<GameDoc | null> => {
      const parsed = GameDocSchema.safeParse(await this.kv.get(KV_GAME_DOC))
      return parsed.success ? parsed.data : null
    },
    save: (doc: GameDoc): Promise<void> => this.kv.set(KV_GAME_DOC, doc),
  }

  // ---- o que o sync e a sessão (S6) usam ----

  /** Os eventos ainda não enviados nem recusados, do mais antigo ao mais novo. */
  async listPending(limit = 200): Promise<PawnlyEvent[]> {
    await this.opening
    return this.pendingRecords()
      .sort((a, b) => (a.occurredAt < b.occurredAt ? -1 : a.occurredAt > b.occurredAt ? 1 : 0))
      .slice(0, limit)
      .map(toEvent)
  }

  /** Grava a resposta do sync: marca os aceitos, os recusados e troca o estado base, numa transação. */
  async applySync(result: SyncApply): Promise<void> {
    await this.opening
    await this.requireDb().applySync(result)
    await this.reload()
    this.channel?.postMessage({ owner: this.owner })
  }

  /**
   * Junta o progresso de convidado ao dono atual (AUTH-04): copia os eventos
   * do banco do convidado como pendentes, com os mesmos ids, e só depois os
   * apaga de lá. Repetir não duplica. Devolve quantos eventos vieram.
   */
  async adoptGuestEvents(): Promise<number> {
    await this.opening
    if (this.owner === GUEST) return 0
    const guest = await this.deps.openDb(GUEST)
    try {
      const events = await guest.allEvents()
      if (events.length === 0) return 0
      await this.requireDb().addEvents(events.map((event) => ({ ...event, synced: 0 as const })))
      await guest.clearEvents()
      await this.reload()
      return events.length
    } finally {
      guest.close()
    }
  }

  /** Apaga o banco local de um dono (sair, excluir a conta). Se for o dono atual, volta para o convidado. */
  async dropOwner(owner: string): Promise<void> {
    await this.opening
    if (owner === this.owner) {
      this.db?.close()
      this.db = null
      await deleteOwnerDb(owner)
      await this.open(GUEST)
    } else {
      await deleteOwnerDb(owner)
    }
  }

  // ---- interno ----

  private requireDb(): OwnerDb {
    if (!this.db) throw new Error('store: o banco ainda não foi aberto (chame open)')
    return this.db
  }

  private async fallBackToMemory(record: StoredEvent): Promise<void> {
    const memory = new MemoryOwnerDb()
    await memory.addEvents([...this.records, record])
    if (this.baseState) await memory.kvSet(KV_BASE_STATE, this.baseState)
    this.db?.close()
    this.db = memory
    this.status = { ...this.status, persistent: false }
  }

  private pendingRecords(): StoredEvent[] {
    return this.records.filter((event) => event.synced === 0 && event.rejected === undefined)
  }

  private async readAll(): Promise<void> {
    const db = this.requireDb()
    this.records = await db.allEvents()
    const base = ProgressStateSchema.safeParse(await db.kvGet(KV_BASE_STATE))
    this.baseState = base.success ? base.data : null
    this.status = { ...this.status, ready: true, persistent: db.persistent }
    this.setSnapshot(this.compute())
  }

  private compute(): Snapshot {
    const usable = this.records.filter((event) => event.rejected === undefined)
    // Conta: o estado base do servidor mais o que ainda não foi enviado. Convidado: o log inteiro.
    const state =
      this.owner === GUEST || this.baseState === null
        ? foldEvents(usable.map(toEvent), emptyProgressState())
        : foldEvents(usable.filter((event) => event.synced === 0).map(toEvent), this.baseState)
    return buildSnapshot(state, {
      today: localDateOf(this.deps.clock(), this.deps.tz()),
      trail: this.deps.content.trail() ?? EMPTY_TRAIL,
      openings: this.deps.content.openings()?.openings ?? [],
    })
  }

  private setSnapshot(snapshot: Snapshot): void {
    this.snapshot = snapshot
    this.status = { ...this.status, owner: this.owner, pending: this.pendingRecords().length }
    this.notify()
  }

  private notify(): void {
    for (const listener of [...this.listeners]) listener()
  }

  private scheduleDayChange(): void {
    if (!this.started) return
    if (this.dayTimer !== null) clearTimeout(this.dayTimer)
    const wait = msUntilNextLocalDay(this.deps.clock(), this.deps.tz()) + 1000
    this.dayTimer = setTimeout(() => this.refresh(), Math.min(wait, 2_000_000_000))
  }

  /** Pede ao navegador para não apagar o banco de quem ainda não instalou o app (Safari). */
  private async askToPersist(): Promise<void> {
    try {
      await navigator.storage?.persist?.()
    } catch {
      // Sem a API, segue como está.
    }
  }
}
