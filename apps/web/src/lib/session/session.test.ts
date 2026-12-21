import { ROUTES, type Session } from '@pawnly/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { callApi } from '../api'
import { store } from '../store'
import {
  checkExpiry,
  clearSession,
  currentOwner,
  ensureStoreOwner,
  getSession,
  getToken,
  markExpired,
  reloadSession,
  SESSION_KEY,
  setSession,
  subscribeSession,
  withoutSessionDrop,
} from './index'

const USER = { id: '11111111-1111-4111-8111-111111111111', email: 'ana@pawnly.test' }
const DAY = 24 * 60 * 60 * 1000

function session(overrides: Partial<Session> = {}): Session {
  return {
    token: 'T'.repeat(43),
    expiresAt: new Date(Date.now() + 30 * DAY).toISOString(),
    user: USER,
    ...overrides,
  }
}

function respond(status: number, body: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })),
  )
}

beforeEach(() => {
  reloadSession()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('sessão no aparelho', () => {
  it('AUTH-01 sem sessão guardada a pessoa é convidada e o banco local é o do convidado', () => {
    expect(getSession()).toEqual({ status: 'guest' })
    expect(currentOwner()).toBe('guest')
    expect(getToken()).toBeNull()
  })

  it('AUTH-01 a sessão que a api devolve deixa a pessoa dentro e fica guardada no aparelho', () => {
    const created = session()
    setSession(created)

    expect(getSession()).toEqual({ status: 'signedIn', user: USER })
    expect(getToken()).toBe(created.token)
    expect(JSON.parse(localStorage.getItem(SESSION_KEY) ?? '{}')).toEqual(created)
  })

  it('AUTH-01 abrir o app de novo com a sessão guardada continua dentro da conta', () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session()))
    reloadSession()

    expect(getSession()).toEqual({ status: 'signedIn', user: USER })
    expect(currentOwner()).toBe(`u-${USER.id}`)
  })

  it('AUTH-05 cada conta tem o próprio banco local, separado do convidado e das outras contas', () => {
    setSession(session())
    expect(currentOwner()).toBe(`u-${USER.id}`)

    const other = { id: '22222222-2222-4222-8222-222222222222', email: 'bia@pawnly.test' }
    setSession(session({ user: other }))
    expect(currentOwner()).toBe(`u-${other.id}`)

    clearSession()
    expect(currentOwner()).toBe('guest')
  })

  it('AUTH-01 sessão guardada que não é uma sessão é ignorada: a pessoa segue como convidada', () => {
    for (const broken of [
      '{',
      '"texto"',
      JSON.stringify({ token: 'x' }),
      JSON.stringify({ user: { id: 'não-é-uuid' } }),
    ]) {
      localStorage.setItem(SESSION_KEY, broken)
      reloadSession()
      expect(getSession(), broken).toEqual({ status: 'guest' })
    }
  })

  it('API-03 sessão vencida: o token sai do aparelho, a conta e o banco local ficam', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: new Date('2026-12-20T15:00:00.000Z') })
    setSession(session())

    vi.setSystemTime(new Date('2027-01-19T15:00:01.000Z')) // 30 dias e 1 segundo depois
    checkExpiry()

    expect(getSession()).toEqual({ status: 'expired', user: USER })
    expect(getToken()).toBeNull()
    expect(currentOwner()).toBe(`u-${USER.id}`)
    expect(JSON.parse(localStorage.getItem(SESSION_KEY) ?? '{}').token).toBeNull()
  })

  it('API-03 a sessão vence sozinha no fim do prazo, com o app aberto', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: new Date('2026-12-20T15:00:00.000Z') })
    setSession(session({ expiresAt: '2026-12-20T16:00:00.000Z' }))
    expect(getSession().status).toBe('signedIn')

    vi.advanceTimersByTime(59 * 60 * 1000)
    expect(getSession().status).toBe('signedIn')
    vi.advanceTimersByTime(2 * 60 * 1000)
    expect(getSession().status).toBe('expired')
  })

  it('API-03 sessão já vencida ao abrir o app começa como expirada, sem mandar o token', () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session({ expiresAt: '2020-01-01T00:00:00.000Z' })))
    reloadSession()

    expect(getSession()).toEqual({ status: 'expired', user: USER })
    expect(getToken()).toBeNull()
  })

  it('API-03 um 401 numa rota com sessão marca a sessão como expirada', async () => {
    setSession(session())
    respond(401, { error: { code: 'invalid_token', message: 'x' } })

    await expect(callApi(ROUTES.me)).rejects.toMatchObject({ status: 401, code: 'invalid_token' })

    expect(getSession()).toEqual({ status: 'expired', user: USER })
    expect(getToken()).toBeNull()
  })

  it('API-03 as rotas com sessão levam o token no cabeçalho Authorization; as públicas, não', async () => {
    const created = session()
    setSession(created)
    respond(200, { user: {} })

    await callApi(ROUTES.me)
    await callApi(ROUTES.authProviders)

    const calls = vi.mocked(fetch).mock.calls
    expect(new Headers(calls[0]?.[1]?.headers).get('authorization')).toBe(`Bearer ${created.token}`)
    expect(new Headers(calls[1]?.[1]?.headers).get('authorization')).toBeNull()
  })

  it('AUTH-03 um 401 de senha errada dentro de withoutSessionDrop não derruba a sessão', async () => {
    setSession(session())
    respond(401, { error: { code: 'invalid_credentials', message: 'x' } })

    await expect(
      withoutSessionDrop(() =>
        callApi(ROUTES.mePassword, { body: { password: 'nova-senha-1', currentPassword: 'x' } }),
      ),
    ).rejects.toMatchObject({ code: 'invalid_credentials' })

    expect(getSession().status).toBe('signedIn')
  })

  it('AUTH-05 quem escuta a sessão é avisado ao entrar, ao expirar e ao sair, e não quando nada muda', () => {
    const seen: string[] = []
    const stop = subscribeSession(() => seen.push(getSession().status))

    setSession(session())
    setSession(session({ token: 'U'.repeat(43) })) // mesma conta, token novo: nada muda para a tela
    markExpired()
    markExpired()
    clearSession()
    stop()
    setSession(session())

    expect(seen).toEqual(['signedIn', 'expired', 'guest'])
  })

  it('AUTH-05 outra aba que entra ou sai muda a sessão desta aba', () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session()))
    window.dispatchEvent(new StorageEvent('storage', { key: SESSION_KEY }))
    expect(getSession().status).toBe('signedIn')

    localStorage.removeItem(SESSION_KEY)
    window.dispatchEvent(new StorageEvent('storage', { key: SESSION_KEY }))
    expect(getSession()).toEqual({ status: 'guest' })
  })

  it('AUTH-05 ensureStoreOwner abre o banco do dono da sessão, e o progresso do convidado não aparece na conta', async () => {
    await store.open('guest')
    await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    expect(store.getStatus().pending).toBe(1)

    setSession(session())
    await ensureStoreOwner()

    expect(store.getStatus().owner).toBe(`u-${USER.id}`)
    expect(store.getStatus().pending).toBe(0)
    expect(store.getSnapshot().streak.current).toBe(0)

    clearSession()
    await ensureStoreOwner()
    expect(store.getStatus().owner).toBe('guest')
    expect(store.getSnapshot().streak.current).toBe(1)
  })
})
