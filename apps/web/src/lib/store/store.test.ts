import { emptyProgressState, foldEvents, type OpeningList, seededRng, type TrailView } from '@pawnly/core'
import { describe, expect, it } from 'vitest'
import { MemoryOwnerDb, openOwnerDb } from './db'
import { ProgressStore, type StoreDeps } from './store'

const SP = 'America/Sao_Paulo'

const TRAIL: TrailView = {
  levels: [
    {
      id: 'iniciante',
      title: 'Iniciante',
      lessons: [
        { id: 'o-peao', title: 'O peão', minutes: 3, icon: 'pawn', steps: 4 },
        { id: 'o-cavalo', title: 'O cavalo', minutes: 4, icon: 'knight', steps: 4 },
      ],
    },
  ],
}

interface Rig {
  store: ProgressStore
  /** Muda o relógio do aparelho. */
  at(iso: string): void
  /** Entrega a trilha, como quando o conteúdo acaba de carregar. */
  loadTrail(trail?: TrailView): void
}

function rig(overrides: Partial<StoreDeps> = {}, startAt = '2026-12-20T15:00:00.000Z'): Rig {
  let now = new Date(startAt)
  let trail: TrailView | undefined = TRAIL
  const openings: OpeningList | undefined = { openings: [] }
  const listeners = new Set<() => void>()
  const store = new ProgressStore({
    clock: () => now,
    tz: () => SP,
    random: seededRng(42),
    openDb: openOwnerDb,
    content: {
      trail: () => trail,
      openings: () => openings,
      subscribe: (listener) => {
        listeners.add(listener)
        return () => listeners.delete(listener)
      },
    },
    ...overrides,
  })
  return {
    store,
    at: (iso) => {
      now = new Date(iso)
    },
    loadTrail: (next = TRAIL) => {
      trail = next
      for (const listener of listeners) listener()
    },
  }
}

describe('store local: gravar primeiro no aparelho', () => {
  it('LES-05 a atividade só é contada depois de gravada, e continua lá ao reabrir o app', async () => {
    const first = rig()
    await first.store.open('guest')
    const result = await first.store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    expect(result.previous.lessons.items['o-peao']).toMatchObject({ state: 'available' })
    expect(result.snapshot.lessons.items['o-peao']).toMatchObject({ state: 'done' })
    expect(result.snapshot.lessons.items['o-cavalo']).toMatchObject({ state: 'available' })
    expect(first.store.getSnapshot()).toBe(result.snapshot)

    // outro carregamento da página: um store novo lê o mesmo banco
    const second = rig()
    await second.store.open('guest')
    expect(second.store.getSnapshot().lessons.items['o-peao']).toMatchObject({ state: 'done' })
    expect(second.store.getSnapshot().streak).toEqual({ current: 1, best: 1, activeToday: true })
    expect(second.store.getStatus()).toMatchObject({ ready: true, persistent: true, owner: 'guest', pending: 1 })
  })

  it('LES-03 o passo concluído fica guardado para a lição recomeçar dali', async () => {
    const first = rig()
    await first.store.open('guest')
    await first.store.appendEvent('lesson.step_done', { lessonId: 'o-peao', step: 0 })
    await first.store.appendEvent('lesson.step_done', { lessonId: 'o-peao', step: 1 })

    const second = rig()
    await second.store.open('guest')
    expect(second.store.getSnapshot().lessons.items['o-peao']).toEqual({ state: 'available', step: 2, requires: null })
    // passo de lição não conta o dia
    expect(second.store.getSnapshot().streak.current).toBe(0)
  })

  it('PRG-02 a primeira atividade do dia leva a sequência a 1 e a segunda não muda nada', async () => {
    const { store } = rig()
    await store.open('guest')
    expect(store.getSnapshot().streak).toEqual({ current: 0, best: 0, activeToday: false })
    const first = await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    expect(first.snapshot.streak).toEqual({ current: 1, best: 1, activeToday: true })
    const second = await store.appendEvent('lesson.completed', { lessonId: 'o-cavalo' })
    expect(second.snapshot.streak).toEqual({ current: 1, best: 1, activeToday: true })
  })

  it('PRG-02 uma atividade em cada dia seguido soma um dia por vez', async () => {
    const { store, at } = rig({}, '2026-12-18T15:00:00.000Z')
    await store.open('guest')
    await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    at('2026-12-19T15:00:00.000Z')
    await store.appendEvent('lesson.completed', { lessonId: 'o-cavalo' })
    at('2026-12-20T15:00:00.000Z')
    const third = await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    expect(third.snapshot.streak).toEqual({ current: 3, best: 3, activeToday: true })
    expect(third.snapshot.today).toBe('2026-12-20')
  })

  it('PRG-01 a atividade das 23:30 conta no dia local da pessoa', async () => {
    // 02:30 UTC de 21/12 ainda é 20/12 em São Paulo
    const { store } = rig({}, '2026-12-21T02:30:00.000Z')
    await store.open('guest')
    const result = await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    expect(result.snapshot.today).toBe('2026-12-20')
    expect(result.snapshot.week.find((day) => day.today)).toEqual({ date: '2026-12-20', active: true, today: true })
  })

  it('PRG-03 um dia inteiro sem atividade zera a sequência quando o app é aberto de novo', async () => {
    const { store, at } = rig({}, '2026-12-18T15:00:00.000Z')
    await store.open('guest')
    await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    at('2026-12-19T15:00:00.000Z')
    await store.appendEvent('lesson.completed', { lessonId: 'o-cavalo' })
    expect(store.getSnapshot().streak.current).toBe(2)

    // no dia seguinte, sem atividade ainda, a sequência continua
    at('2026-12-20T09:00:00.000Z')
    store.refresh()
    expect(store.getSnapshot().streak).toEqual({ current: 2, best: 2, activeToday: false })

    // o dia 20 passou inteiro sem atividade: na abertura do dia 21 a sequência é 0
    at('2026-12-21T09:00:00.000Z')
    const reopened = rig({}, '2026-12-21T09:00:00.000Z')
    await reopened.store.open('guest')
    expect(reopened.store.getSnapshot().streak).toEqual({ current: 0, best: 2, activeToday: false })
  })

  it('PRG-03 com o app aberto, "hoje" é relido quando a aba volta a ficar visível', async () => {
    const { store, at } = rig({}, '2026-12-18T15:00:00.000Z')
    store.start()
    await store.open('guest')
    await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    expect(store.getSnapshot().streak.current).toBe(1)

    at('2026-12-20T15:00:00.000Z')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(store.getSnapshot().today).toBe('2026-12-20')
    expect(store.getSnapshot().streak.current).toBe(0)
  })

  it('LES-05 quando a trilha chega depois, o snapshot passa a mostrar o desbloqueio', async () => {
    const { store, loadTrail } = rig()
    loadTrail({ levels: [] })
    await store.open('guest')
    await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    expect(store.getSnapshot().lessons.total).toBe(0)

    loadTrail(TRAIL)
    expect(store.getSnapshot().lessons).toMatchObject({ done: 1, total: 2, next: 'o-cavalo' })
  })

  it('LES-05 quem escuta o store é avisado a cada atividade', async () => {
    const { store } = rig()
    await store.open('guest')
    let calls = 0
    const stop = store.subscribe(() => calls++)
    const appended: string[] = []
    store.onAppend((event) => appended.push(event.kind))
    await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    expect(calls).toBeGreaterThan(0)
    expect(appended).toEqual(['lesson.completed'])
    stop()
  })

  it('LES-05 sem IndexedDB o app continua em memória e avisa que não está guardando', async () => {
    const { store } = rig({ openDb: async () => new MemoryOwnerDb() })
    await store.open('guest')
    expect(store.getStatus()).toMatchObject({ ready: true, persistent: false })
    const result = await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    expect(result.snapshot.streak.current).toBe(1)
  })

  it('LES-05 se a gravação falhar no meio do uso, o store cai para memória sem perder o que já tinha', async () => {
    let fail = false
    const { store } = rig({
      openDb: async (owner) => {
        const real = await openOwnerDb(owner)
        return {
          persistent: real.persistent,
          allEvents: () => real.allEvents(),
          addEvents: (events) => real.addEvents(events),
          clearEvents: () => real.clearEvents(),
          kvGet: (key) => real.kvGet(key),
          kvSet: (key, value) => real.kvSet(key, value),
          applySync: (result) => real.applySync(result),
          close: () => real.close(),
          putEvent: (event) => (fail ? Promise.reject(new Error('QuotaExceededError')) : real.putEvent(event)),
        }
      },
    })
    await store.open('guest')
    await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    fail = true
    const result = await store.appendEvent('lesson.completed', { lessonId: 'o-cavalo' })
    expect(result.snapshot.lessons.done).toBe(2)
    expect(store.getStatus().persistent).toBe(false)
  })
})

describe('store local: comemorações e documentos', () => {
  it('MAS-06 fechar o último passo de um nível da trilha deixa uma comemoração para a casca mostrar', async () => {
    const { store } = rig()
    await store.open('guest')
    const first = await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    expect(first.celebrations).toEqual([])
    expect(store.getCelebration()).toBeNull()

    const second = await store.appendEvent('lesson.completed', { lessonId: 'o-cavalo' })
    expect(second.celebrations).toEqual([{ kind: 'trail_level_done', levelId: 'iniciante' }])
    expect(store.getCelebration()).toEqual({ kind: 'trail_level_done', levelId: 'iniciante' })

    store.dismissCelebration()
    expect(store.getCelebration()).toBeNull()
  })

  it('PLY-08 a partida guardada volta igual ao reabrir, e documento fora do contrato é descartado', async () => {
    const doc = {
      gameId: '5b0e0a8e-9f1b-4c7a-8d2e-3f4a5b6c7d8e',
      status: 'in_progress' as const,
      level: 3,
      humanColor: 'white' as const,
      allowTakeback: true,
      moves: ['e2e4', 'e7e5'],
      updatedAt: '2026-12-20T15:00:00.000Z',
    }
    const first = rig()
    await first.store.open('guest')
    expect(await first.store.gameDoc.load()).toBeNull()
    await first.store.gameDoc.save(doc)

    const second = rig()
    await second.store.open('guest')
    expect(await second.store.gameDoc.load()).toEqual(doc)

    await second.store.kv.set('gameDoc', { ...doc, moves: ['lance torto'] })
    expect(await second.store.gameDoc.load()).toBeNull()
  })

  it('PUZ-05 os documentos do dono (como o lote de quebra-cabeças) ficam guardados por chave', async () => {
    const first = rig()
    await first.store.open('guest')
    expect(await first.store.kv.get('puzzleBatch')).toBeUndefined()
    await first.store.kv.set('puzzleBatch', { ids: ['a', 'b'] })
    const second = rig()
    await second.store.open('guest')
    expect(await second.store.kv.get('puzzleBatch')).toEqual({ ids: ['a', 'b'] })
  })
})

describe('store local: um banco por dono e o que o sync usa', () => {
  it('AUTH-05 o progresso de um dono não aparece para outro', async () => {
    const { store } = rig()
    await store.open('guest')
    await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })

    await store.open('u-ana')
    expect(store.getSnapshot().lessons.done).toBe(0)
    expect(store.getSnapshot().streak.current).toBe(0)
    expect(store.getStatus()).toMatchObject({ owner: 'u-ana', pending: 0 })
    await store.appendEvent('lesson.completed', { lessonId: 'o-cavalo' })

    await store.open('u-bia')
    expect(store.getSnapshot().lessons.done).toBe(0)

    await store.open('guest')
    expect(store.getSnapshot().lessons.items['o-peao']).toMatchObject({ state: 'done' })
    expect(store.getSnapshot().lessons.items['o-cavalo']).toMatchObject({ state: 'available' })
  })

  it('PRG-06 a resposta do sync marca os eventos como enviados e a atividade não conta duas vezes', async () => {
    const { store } = rig()
    await store.open('u-ana')
    await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    const pending = await store.listPending()
    expect(pending).toHaveLength(1)
    expect(pending[0]).not.toHaveProperty('synced')

    // o servidor recalcula o estado com o evento que recebeu
    await store.applySync({ accepted: pending.map((event) => event.id), rejected: [], state: foldEvents(pending) })
    expect(await store.listPending()).toEqual([])
    expect(store.getStatus().pending).toBe(0)
    expect(store.getSnapshot().lessons.done).toBe(1)
    expect(store.getSnapshot().streak.current).toBe(1)

    // a resposta chega de novo (pedido repetido): nada muda
    await store.applySync({ accepted: pending.map((event) => event.id), rejected: [], state: foldEvents(pending) })
    expect(store.getSnapshot().lessons.done).toBe(1)
    expect(store.getSnapshot().streak.current).toBe(1)
  })

  it('PRG-06 o que ainda não foi enviado soma por cima do estado que o servidor devolveu', async () => {
    const { store, at } = rig({}, '2026-12-19T15:00:00.000Z')
    await store.open('u-ana')
    await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    const sent = await store.listPending()
    await store.applySync({ accepted: sent.map((event) => event.id), rejected: [], state: foldEvents(sent) })

    at('2026-12-20T15:00:00.000Z')
    await store.appendEvent('lesson.completed', { lessonId: 'o-cavalo' })
    expect(store.getStatus().pending).toBe(1)
    expect(store.getSnapshot().lessons.done).toBe(2)
    expect(store.getSnapshot().streak.current).toBe(2)
  })

  it('PRG-06 evento recusado pelo servidor fica fora do snapshot e não é reenviado', async () => {
    const { store } = rig()
    await store.open('u-ana')
    await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    const [event] = await store.listPending()
    if (!event) throw new Error('faltou o evento pendente')
    await store.applySync({
      accepted: [],
      rejected: [{ id: event.id, code: 'invalid_event' }],
      state: emptyProgressState(),
    })
    expect(await store.listPending()).toEqual([])
    expect(store.getSnapshot().lessons.done).toBe(0)
  })

  it('AUTH-04 o progresso de convidado entra na conta uma vez só, com os mesmos eventos', async () => {
    const { store } = rig()
    await store.open('guest')
    await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    const guestEvents = await store.listPending()

    await store.open('u-ana')
    expect(await store.adoptGuestEvents()).toBe(1)
    expect((await store.listPending()).map((event) => event.id)).toEqual(guestEvents.map((event) => event.id))
    expect(store.getSnapshot().lessons.done).toBe(1)
    // repetir o passo não duplica
    expect(await store.adoptGuestEvents()).toBe(0)
    expect(await store.listPending()).toHaveLength(1)

    await store.open('guest')
    expect(store.getSnapshot().lessons.done).toBe(0)
  })

  it('AUTH-06 apagar o banco de um dono leva o progresso local dele e volta para o convidado', async () => {
    const { store } = rig()
    await store.open('u-ana')
    await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    await store.dropOwner('u-ana')
    expect(store.getStatus().owner).toBe('guest')

    await store.open('u-ana')
    expect(store.getSnapshot().lessons.done).toBe(0)
    expect(await store.listPending()).toEqual([])
  })
})
