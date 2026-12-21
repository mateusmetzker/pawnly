import type { GameDoc, PawnlyEvent, ProgressState, SyncResponse } from '@pawnly/core'

/**
 * O motor de sync (PRG-05, PRG-06, N2): com conta, envia os eventos pendentes
 * em lote e troca o estado base pelo que o servidor recalculou.
 *
 * - Nada conta duas vezes: o servidor ignora o evento que já tem, e o aparelho
 *   só marca como enviado o que voltou em `accepted`, na mesma transação que
 *   troca o estado base (`store.applySync`).
 * - Falhou: tudo continua pendente e o motor tenta de novo em 2, 5, 15 e
 *   depois a cada 60 segundos, e também quando a rede volta, quando a aba
 *   volta a ficar visível e 1 segundo depois de cada atividade nova.
 * - Convidado e sessão vencida nunca enviam nada.
 *
 * Tudo o que o motor usa de fora entra por `SyncDeps`, para os testes
 * trocarem a rede e o relógio.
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

/** O que o motor usa do store local. */
export interface SyncStore {
  onAppend(listener: (event: PawnlyEvent) => void): () => void
  listPending(limit?: number): Promise<PawnlyEvent[]>
  applySync(result: {
    accepted: readonly string[]
    rejected: readonly { id: string; code: string }[]
    state: ProgressState
  }): Promise<void>
  getStatus(): { owner: string }
  gameDoc: { load(): Promise<GameDoc | null>; save(doc: GameDoc): Promise<void> }
}

/** Falha de rede (sem resposta) ou falha com resposta. O 401 já foi tratado pela sessão. */
export type SyncFailure = 'network' | 'unauthorized' | 'other'

export interface SyncDeps {
  store: SyncStore
  /** `true` só com conta e token válido. */
  signedIn: () => boolean
  /** O dono do banco local da sessão. */
  owner: () => string
  /** Espera o store estar aberto no banco do dono da sessão. */
  ensureOwner: () => Promise<void>
  subscribeSession: (listener: () => void) => () => void
  /** `POST /v1/sync`. */
  send: (body: { tz: string; events: PawnlyEvent[] }) => Promise<SyncResponse>
  /** `PUT /v1/me/game`: devolve a cópia que ficou no servidor. */
  putGame: (doc: GameDoc) => Promise<{ game: GameDoc; applied: boolean }>
  /** `GET /v1/me/game`. */
  getGame: () => Promise<{ game: GameDoc | null }>
  /** Diz que tipo de falha foi. */
  classify: (error: unknown) => SyncFailure
  tz: () => string
}

/** Quantos eventos vão por pedido (o limite do contrato). */
export const SYNC_BATCH = 200
/** Espera depois de uma atividade nova, para juntar as que vêm em seguida. */
export const APPEND_DELAY_MS = 1000
/** Esperas entre tentativas depois de uma falha; a última se repete. */
export const RETRY_DELAYS_MS = [2000, 5000, 15_000, 60_000] as const

const LOCK_NAME = 'pawnly-sync'

/** Uma aba por vez, quando o navegador tem Web Locks. Sem ele, a idempotência do servidor cobre. */
async function exclusive<T>(run: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks
  if (!locks || typeof locks.request !== 'function') return run()
  return locks.request(LOCK_NAME, run)
}

export class RemoteSync implements SyncEngine {
  private readonly deps: SyncDeps
  private current: SyncStatus = 'disabled'
  private readonly listeners = new Set<() => void>()
  private started = false
  private cleanups: (() => void)[] = []
  private timer: ReturnType<typeof setTimeout> | null = null
  private running: Promise<void> | null = null
  private again = false
  private failures = 0

  constructor(deps: SyncDeps) {
    this.deps = deps
  }

  get status(): SyncStatus {
    return this.current
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  start(): void {
    if (this.started) return
    this.started = true
    this.cleanups.push(
      this.deps.store.onAppend(() => this.schedule(APPEND_DELAY_MS)),
      this.deps.subscribeSession(() => this.onSessionChange()),
    )
    if (typeof window !== 'undefined') {
      const online = () => this.requestSync()
      const visible = () => {
        if (document.visibilityState === 'visible') this.requestSync()
      }
      window.addEventListener('online', online)
      document.addEventListener('visibilitychange', visible)
      this.cleanups.push(
        () => window.removeEventListener('online', online),
        () => document.removeEventListener('visibilitychange', visible),
      )
    }
    this.onSessionChange()
  }

  stop(): void {
    this.started = false
    for (const cleanup of this.cleanups) cleanup()
    this.cleanups = []
    this.clearTimer()
    this.failures = 0
    this.setStatus('disabled')
  }

  requestSync(): void {
    if (!this.started) return
    this.schedule(0)
  }

  /**
   * Sincroniza agora e espera terminar. Resolve `true` quando o servidor
   * respondeu e nada ficou pendente da última leitura; `false` se falhou ou
   * se não há sessão. É o que "Sair" chama antes de apagar o banco local.
   */
  async flush(): Promise<boolean> {
    if (!this.deps.signedIn()) return false
    // Uma rodada que já estava no ar pode não ter visto a última atividade: espera e roda outra, inteira.
    if (this.running) await this.running
    this.again = false
    this.clearTimer()
    await this.run()
    return this.current === 'idle'
  }

  private onSessionChange(): void {
    this.clearTimer()
    this.failures = 0
    if (!this.deps.signedIn()) {
      this.setStatus('disabled')
      return
    }
    this.requestSync()
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
  }

  private schedule(delayMs: number): void {
    if (!this.started || !this.deps.signedIn()) return
    this.clearTimer()
    this.timer = setTimeout(() => {
      this.timer = null
      void this.run()
    }, delayMs)
  }

  /** Uma rodada por vez. Um pedido que chega no meio fica marcado e roda logo depois. */
  private run(): Promise<void> {
    if (this.running) {
      this.again = true
      return this.running
    }
    const round = this.round().finally(() => {
      this.running = null
      if (this.again) {
        this.again = false
        this.schedule(0)
      }
    })
    this.running = round
    return round
  }

  private async round(): Promise<void> {
    if (!this.deps.signedIn()) {
      this.setStatus('disabled')
      return
    }
    this.setStatus('syncing')
    try {
      await exclusive(async () => {
        await this.deps.ensureOwner()
        await this.pushEvents()
        await this.syncGame()
      })
      if (!this.deps.signedIn()) {
        this.setStatus('disabled')
        return
      }
      this.failures = 0
      this.setStatus('idle')
    } catch (error) {
      const failure = this.deps.classify(error)
      // Sessão vencida ou encerrada: a sessão já apagou o token; não há o que tentar de novo.
      if (failure === 'unauthorized' || !this.deps.signedIn()) {
        this.setStatus('disabled')
        return
      }
      this.setStatus(failure === 'network' ? 'offline' : 'error')
      const delay = RETRY_DELAYS_MS[Math.min(this.failures, RETRY_DELAYS_MS.length - 1)] as number
      this.failures++
      this.schedule(delay)
    }
  }

  /** Envia os pendentes, um lote por vez, e grava a resposta de cada lote. */
  private async pushEvents(): Promise<void> {
    for (;;) {
      const owner = this.deps.owner()
      const events = await this.deps.store.listPending(SYNC_BATCH)
      const result = await this.deps.send({ tz: this.deps.tz(), events })
      // A sessão mudou enquanto o pedido estava no ar: a resposta é de outra conta e é descartada.
      if (!this.deps.signedIn() || this.deps.owner() !== owner || this.deps.store.getStatus().owner !== owner) return
      await this.deps.store.applySync({ accepted: result.accepted, rejected: result.rejected, state: result.state })
      if (events.length < SYNC_BATCH) return
    }
  }

  /**
   * A partida em andamento segue a conta como documento (DA-22): vale a cópia
   * mais nova. Com partida no aparelho, envia e fica com a que o servidor
   * guardou; sem partida, busca a da conta. Falha aqui não derruba o sync dos
   * eventos: a partida vai de novo na próxima rodada.
   */
  private async syncGame(): Promise<void> {
    const owner = this.deps.owner()
    try {
      const local = await this.deps.store.gameDoc.load()
      const remote = local ? (await this.deps.putGame(local)).game : (await this.deps.getGame()).game
      if (!this.deps.signedIn() || this.deps.owner() !== owner || this.deps.store.getStatus().owner !== owner) return
      if (remote && (!local || remote.updatedAt > local.updatedAt)) await this.deps.store.gameDoc.save(remote)
    } catch (error) {
      if (this.deps.classify(error) === 'unauthorized') throw error
    }
  }

  private setStatus(status: SyncStatus): void {
    if (this.current === status) return
    this.current = status
    for (const listener of [...this.listeners]) listener()
  }
}
