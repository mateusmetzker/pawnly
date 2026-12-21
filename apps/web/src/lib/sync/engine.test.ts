import {
  buildSnapshot,
  EMPTY_TRAIL,
  foldEvents,
  type GameDoc,
  type PawnlyEvent,
  type SyncResponse,
  seededRng,
  validateEvent,
} from '@pawnly/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fixtureContent } from '../../test/fixture-content'
import { openOwnerDb, ProgressStore } from '../store'
import { RemoteSync, type SyncFailure } from './engine'

// O motor de sync com o store de verdade (sobre o IndexedDB falso) e um servidor de mentira que
// guarda os eventos por id e recalcula o estado com as funções do core, como a api faz.

const TZ = 'America/Sao_Paulo'
const OWNER = 'u-11111111-1111-4111-8111-111111111111'

class Failure extends Error {
  readonly kind: SyncFailure
  constructor(kind: SyncFailure) {
    super(kind)
    this.kind = kind
  }
}

function trailOf() {
  const content = fixtureContent()
  return {
    levels: content.trail.levels.map((level) => ({ id: level.id, lessons: level.lessons.map((id) => ({ id })) })),
  }
}

function fakeServer() {
  const events = new Map<string, PawnlyEvent>()
  const batches: PawnlyEvent[][] = []
  let game: GameDoc | null = null
  const server = {
    events,
    batches,
    /** `network`: sem resposta. `lost`: grava e perde a resposta. `error`: 500. `unauthorized`: 401. */
    mode: 'ok' as 'ok' | 'network' | 'lost' | 'error' | 'unauthorized',
    /** Ids que o servidor recusa, como faria com um evento adulterado. */
    refuse: new Set<string>(),
    onUnauthorized: () => {},
    hold: null as Promise<void> | null,
    get game() {
      return game
    },
    set game(doc: GameDoc | null) {
      game = doc
    },
    gameCalls: [] as string[],
    async send(body: { tz: string; events: PawnlyEvent[] }): Promise<SyncResponse> {
      batches.push(body.events)
      if (server.hold) await server.hold
      if (server.mode === 'network') throw new Failure('network')
      if (server.mode === 'error') throw new Failure('other')
      if (server.mode === 'unauthorized') {
        server.onUnauthorized()
        throw new Failure('unauthorized')
      }
      const accepted: string[] = []
      const rejected: { id: string; code: 'invalid_event' }[] = []
      for (const raw of body.events) {
        const checked = validateEvent(raw)
        if (!checked.ok || server.refuse.has(raw.id)) {
          rejected.push({ id: raw.id, code: 'invalid_event' })
          continue
        }
        if (!events.has(raw.id)) events.set(raw.id, checked.event)
        accepted.push(raw.id)
      }
      if (server.mode === 'lost') {
        server.mode = 'ok'
        throw new Failure('network')
      }
      const state = foldEvents([...events.values()])
      const snapshot = buildSnapshot(state, { today: '2026-12-20', trail: EMPTY_TRAIL, openings: [] })
      return { accepted, rejected, state, snapshot }
    },
    async putGame(doc: GameDoc) {
      server.gameCalls.push('put')
      const applied = game === null || game.updatedAt < doc.updatedAt
      if (applied) game = doc
      return { game: game as GameDoc, applied }
    },
    async getGame() {
      server.gameCalls.push('get')
      return { game }
    },
  }
  return server
}

interface Rig {
  store: ProgressStore
  engine: RemoteSync
  server: ReturnType<typeof fakeServer>
  /** Troca a sessão: `null` é convidado. */
  setOwner(owner: string | null): void
  signIn(): void
  expire(): void
}

async function rig(options: { owner?: string | null } = {}): Promise<Rig> {
  const server = fakeServer()
  const trail = trailOf()
  const store = new ProgressStore({
    clock: () => new Date(),
    tz: () => TZ,
    random: seededRng(Math.floor(Math.random() * 1e9)),
    openDb: openOwnerDb,
    content: { trail: () => trail as never, openings: () => undefined, subscribe: () => () => {} },
  })
  let owner: string | null = options.owner === undefined ? OWNER : options.owner
  let signedIn = owner !== null
  const sessionListeners = new Set<() => void>()
  const notify = () => {
    for (const listener of [...sessionListeners]) listener()
  }
  await store.open(owner ?? 'guest')

  const engine = new RemoteSync({
    store,
    signedIn: () => signedIn,
    owner: () => owner ?? 'guest',
    ensureOwner: async () => {
      await store.reload()
      if (store.getStatus().owner !== (owner ?? 'guest')) await store.open(owner ?? 'guest')
    },
    subscribeSession: (listener) => {
      sessionListeners.add(listener)
      return () => sessionListeners.delete(listener)
    },
    send: (body) => server.send(body),
    putGame: (doc) => server.putGame(doc),
    getGame: () => server.getGame(),
    classify: (error) => (error instanceof Failure ? error.kind : 'other'),
    tz: () => TZ,
  })
  const expire = () => {
    signedIn = false
    notify()
  }
  server.onUnauthorized = expire
  return {
    store,
    engine,
    server,
    setOwner(next) {
      owner = next
      signedIn = next !== null
      notify()
    },
    signIn() {
      signedIn = true
      notify()
    },
    expire,
  }
}

/** Deixa o motor e o IndexedDB falso andarem sem passar tempo. */
async function settle(): Promise<void> {
  for (let i = 0; i < 6; i++) {
    await vi.advanceTimersByTimeAsync(0)
    await new Promise<void>((resolve) => setImmediate(resolve))
  }
}

async function advance(ms: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms)
  await settle()
}

const lessons = (store: ProgressStore) => store.getSnapshot().lessons
const streak = (store: ProgressStore) => store.getSnapshot().streak.current

let current: Rig | undefined

async function start(options: { owner?: string | null } = {}): Promise<Rig> {
  current = await rig(options)
  current.engine.start()
  await settle()
  return current
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: new Date('2026-12-20T15:00:00.000Z') })
})

afterEach(() => {
  current?.engine.stop()
  current = undefined
  vi.useRealTimers()
})

describe('motor de sync: enviar o que foi feito', () => {
  it('PRG-06 com conta, a atividade concluída é enviada 1 segundo depois e deixa de estar pendente', async () => {
    const { store, server } = await start()
    const sentBefore = server.batches.length

    await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    expect(store.getStatus().pending).toBe(1)
    await advance(900)
    expect(server.batches.length).toBe(sentBefore)

    await advance(200)
    expect(server.events.size).toBe(1)
    expect(store.getStatus().pending).toBe(0)
    expect(lessons(store).done).toBe(1)
    expect(streak(store)).toBe(1)
  })

  it('PRG-06 convidado nunca envia nada: o progresso fica só no aparelho', async () => {
    const { store, server, engine } = await start({ owner: null })

    await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    await advance(120_000)

    expect(server.batches).toEqual([])
    expect(engine.status).toBe('disabled')
    expect(lessons(store).done).toBe(1)
  })

  it('PRG-06 sem rede a atividade fica no aparelho e conta na tela; quando a rede volta, é enviada uma vez', async () => {
    const { store, server, engine } = await start()
    server.mode = 'network'

    await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    await advance(1100)

    // nada chegou ao servidor, e a pessoa vê a atividade contada
    expect(server.events.size).toBe(0)
    expect(engine.status).toBe('offline')
    expect(store.getStatus().pending).toBe(1)
    expect(lessons(store).done).toBe(1)
    expect(streak(store)).toBe(1)

    server.mode = 'ok'
    window.dispatchEvent(new Event('online'))
    await settle()

    expect(server.events.size).toBe(1)
    expect(engine.status).toBe('idle')
    expect(store.getStatus().pending).toBe(0)
    // continua contando uma vez só
    expect(lessons(store).done).toBe(1)
    expect(streak(store)).toBe(1)
  })

  it('PRG-06 a resposta se perde: o lote vai de novo e a atividade não conta duas vezes', async () => {
    const { store, server } = await start()
    server.mode = 'lost'

    await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    await advance(1100)
    // o servidor gravou, mas o aparelho não soube: continua pendente
    expect(server.events.size).toBe(1)
    expect(store.getStatus().pending).toBe(1)
    expect(lessons(store).done).toBe(1)

    await advance(2100)

    const sends = server.batches.filter((batch) => batch.length === 1)
    expect(sends).toHaveLength(2)
    expect(sends[0]?.[0]?.id).toBe(sends[1]?.[0]?.id)
    expect(server.events.size).toBe(1)
    expect(store.getStatus().pending).toBe(0)
    expect(lessons(store).done).toBe(1)
    expect(streak(store)).toBe(1)
    expect(store.getSnapshot().streak.best).toBe(1)
  })

  it('PRG-06 depois de uma falha, tenta de novo em 2, 5, 15 e depois a cada 60 segundos', async () => {
    const { store, server, engine } = await start()
    server.mode = 'error'
    await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    await advance(1000)
    const first = server.batches.length
    expect(engine.status).toBe('error')

    const attemptsAfter = async (ms: number) => {
      await advance(ms)
      return server.batches.length - first
    }
    expect(await attemptsAfter(1900)).toBe(0)
    expect(await attemptsAfter(200)).toBe(1) // 2 s
    expect(await attemptsAfter(4800)).toBe(1)
    expect(await attemptsAfter(300)).toBe(2) // + 5 s
    expect(await attemptsAfter(14_800)).toBe(2)
    expect(await attemptsAfter(300)).toBe(3) // + 15 s
    expect(await attemptsAfter(59_800)).toBe(3)
    expect(await attemptsAfter(300)).toBe(4) // + 60 s
    expect(await attemptsAfter(60_100)).toBe(5) // e de novo a cada 60 s

    // nada se perdeu no caminho
    expect(store.getStatus().pending).toBe(1)
    server.mode = 'ok'
    await advance(60_100)
    expect(server.events.size).toBe(1)
    expect(store.getStatus().pending).toBe(0)
    expect(engine.status).toBe('idle')
  })

  it('PRG-06 voltar à aba envia o que estava esperando', async () => {
    const { store, server } = await start()
    server.mode = 'network'
    await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    await advance(1100)
    expect(server.events.size).toBe(0)

    server.mode = 'ok'
    document.dispatchEvent(new Event('visibilitychange'))
    await settle()

    expect(server.events.size).toBe(1)
    expect(store.getStatus().pending).toBe(0)
  })

  it('PRG-06 atividade feita enquanto um envio está no ar não se perde nem conta duas vezes', async () => {
    const { store, server } = await start()
    await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    let release: () => void = () => {}
    server.hold = new Promise<void>((resolve) => {
      release = resolve
    })
    await advance(1100)

    // o primeiro envio está parado no servidor; a pessoa conclui outra lição
    await store.appendEvent('lesson.completed', { lessonId: 'o-cavalo' })
    expect(lessons(store).done).toBe(2)
    server.hold = null
    release()
    await settle()

    // a resposta do primeiro envio não apaga a segunda atividade da tela
    expect(lessons(store).done).toBe(2)
    await advance(1100)
    expect(server.events.size).toBe(2)
    expect(store.getStatus().pending).toBe(0)
    expect(lessons(store).done).toBe(2)
    expect(streak(store)).toBe(1)
  })

  it('PRG-06 mais de 200 atividades pendentes vão em lotes de até 200, e todas chegam', async () => {
    const { store, server, engine } = await start()
    server.mode = 'network'
    for (let index = 0; index < 205; index++) {
      await store.appendEvent('puzzle.solved', { puzzleId: `p${index}`, puzzleRating: 600, misses: 1, hintUsed: false })
    }
    await advance(1100)
    const before = server.batches.length

    server.mode = 'ok'
    expect(await engine.flush()).toBe(true)

    const sizes = server.batches.slice(before).map((batch) => batch.length)
    expect(sizes).toEqual([200, 5])
    expect(server.events.size).toBe(205)
    expect(store.getStatus().pending).toBe(0)
    expect(store.getSnapshot().puzzles.solved).toBe(205)
  })

  it('PRG-06 evento recusado pelo servidor fica no aparelho, não é reenviado e sai do progresso da conta', async () => {
    const { store, server } = await start()
    const { snapshot } = await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    expect(snapshot.lessons.done).toBe(1)
    const [pending] = await store.listPending()
    server.refuse.add(pending?.id ?? '')

    await advance(1100)
    expect(server.events.size).toBe(0)
    expect(store.getStatus().pending).toBe(0)
    expect(lessons(store).done).toBe(0)

    // as próximas rodadas não mandam o recusado de novo
    const before = server.batches.length
    await store.appendEvent('lesson.completed', { lessonId: 'o-cavalo' })
    await advance(1100)
    const sent = server.batches.slice(before).flat()
    expect(sent.map((event) => event.id)).not.toContain(pending?.id)
    expect(sent).toHaveLength(1)
  })

  it('PRG-06 flush diz se tudo chegou: verdadeiro com rede, falso sem', async () => {
    const { store, server, engine } = await start()
    await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })

    server.mode = 'network'
    expect(await engine.flush()).toBe(false)
    expect(store.getStatus().pending).toBe(1)

    server.mode = 'ok'
    expect(await engine.flush()).toBe(true)
    expect(store.getStatus().pending).toBe(0)
  })
})

describe('motor de sync: o progresso da conta em outro aparelho', () => {
  it('PRG-05 ao abrir num aparelho novo, o progresso e a sequência da conta aparecem', async () => {
    const first = await rig()
    first.engine.start()
    await settle()
    await first.store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    await first.store.appendEvent('lesson.completed', { lessonId: 'o-cavalo' })
    await advance(1100)
    first.engine.stop()
    const onServer = [...first.server.events.values()]

    // outro aparelho: banco local vazio, mesma conta, o servidor com os dois eventos
    const other = await rig({ owner: 'u-22222222-2222-4222-8222-222222222222' })
    for (const event of onServer) other.server.events.set(event.id, event)
    expect(lessons(other.store).done).toBe(0)
    other.engine.start()
    await settle()
    current = other

    expect(lessons(other.store).done).toBe(2)
    expect(streak(other.store)).toBe(1)
    expect(other.store.getSnapshot().lessons.next).toBe('a-torre')
    expect(other.store.getStatus().pending).toBe(0)
  })

  it('PRG-05 o que foi feito aqui soma ao que a conta já tinha, sem repetir o que os dois têm', async () => {
    const { store, server, engine } = await start()
    await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    await advance(1100)
    // o outro aparelho da conta concluiu a segunda lição
    const [mine] = [...server.events.values()]
    const fromOther = { ...(mine as PawnlyEvent), id: '33333333-3333-4333-8333-333333333333' } as PawnlyEvent
    server.events.set(fromOther.id, { ...fromOther, payload: { lessonId: 'o-cavalo' } } as PawnlyEvent)

    expect(await engine.flush()).toBe(true)

    expect(lessons(store).done).toBe(2)
    expect(streak(store)).toBe(1)
  })
})

describe('motor de sync: sessão', () => {
  it('PRG-06 sessão encerrada pelo servidor: nada é apagado, o pendente fica no aparelho e o motor para de tentar', async () => {
    const { store, server, engine } = await start()
    server.mode = 'unauthorized'

    await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    await advance(1100)

    expect(engine.status).toBe('disabled')
    expect(store.getStatus().pending).toBe(1)
    expect(lessons(store).done).toBe(1)
    const attempts = server.batches.length
    await advance(300_000)
    expect(server.batches.length).toBe(attempts)
  })

  it('PRG-06 entrando de novo na mesma conta, o que ficou pendente é enviado', async () => {
    const rigged = await start()
    const { store, server, engine } = rigged
    server.mode = 'unauthorized'
    await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    await advance(1100)
    expect(server.events.size).toBe(0)

    server.mode = 'ok'
    rigged.signIn()
    await settle()

    expect(server.events.size).toBe(1)
    expect(store.getStatus().pending).toBe(0)
    expect(engine.status).toBe('idle')
  })

  it('AUTH-05 resposta que chega depois de a pessoa sair é descartada: nada da conta entra no banco de convidado', async () => {
    const rigged = await start()
    const { store, server } = rigged
    await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    await advance(1100)
    expect(server.events.size).toBe(1)

    // um pedido de sync fica no ar e a pessoa sai da conta antes de a resposta chegar
    let release: () => void = () => {}
    server.hold = new Promise<void>((resolve) => {
      release = resolve
    })
    rigged.engine.requestSync()
    await settle()
    rigged.setOwner(null)
    await store.open('guest')
    server.hold = null
    release()
    await settle()

    // o convidado deste aparelho não herda o progresso da conta
    expect(store.getStatus().owner).toBe('guest')
    expect(lessons(store).done).toBe(0)
    expect(streak(store)).toBe(0)
    const guest = await openOwnerDb('guest')
    expect(await guest.kvGet('baseState')).toBeUndefined()
    expect(await guest.allEvents()).toEqual([])
    guest.close()
  })
})

describe('motor de sync: a partida segue a conta', () => {
  const game = (overrides: Partial<GameDoc> = {}): GameDoc => ({
    gameId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    status: 'in_progress',
    level: 2,
    humanColor: 'white',
    allowTakeback: true,
    moves: ['e2e4'],
    updatedAt: '2026-12-20T14:00:00.000Z',
    ...overrides,
  })

  it('PRG-05 a partida em andamento deste aparelho vai para a conta', async () => {
    const { store, server, engine } = await start()
    await store.gameDoc.save(game())

    expect(await engine.flush()).toBe(true)

    expect(server.game).toEqual(game())
  })

  it('PRG-05 num aparelho sem partida, a da conta passa a ser a partida guardada', async () => {
    const rigged = await rig()
    rigged.server.game = game({ moves: ['e2e4', 'e7e5'] })
    current = rigged
    rigged.engine.start()
    await settle()

    expect(await rigged.store.gameDoc.load()).toEqual(game({ moves: ['e2e4', 'e7e5'] }))
  })

  it('PRG-05 vale a cópia mais nova: a da conta substitui a antiga do aparelho, e a nova do aparelho substitui a da conta', async () => {
    const { store, server, engine } = await start()
    await store.gameDoc.save(game())
    server.game = game({ moves: ['e2e4', 'e7e5', 'g1f3'], updatedAt: '2026-12-20T14:30:00.000Z' })

    await engine.flush()
    expect(await store.gameDoc.load()).toEqual(server.game)

    const newer = game({ moves: ['d2d4'], updatedAt: '2026-12-20T14:45:00.000Z' })
    await store.gameDoc.save(newer)
    await engine.flush()
    expect(server.game).toEqual(newer)
  })

  it('PRG-06 falha ao enviar a partida não segura o progresso: os eventos entram do mesmo jeito', async () => {
    const { store, server, engine } = await start()
    await store.gameDoc.save(game())
    server.putGame = async () => {
      throw new Failure('network')
    }
    await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })

    expect(await engine.flush()).toBe(true)

    expect(server.events.size).toBe(1)
    expect(store.getStatus().pending).toBe(0)
  })
})
