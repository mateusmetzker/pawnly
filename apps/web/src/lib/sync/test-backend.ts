import { type Content, toTrailView } from '@pawnly/content'
import {
  buildSnapshot,
  foldEvents,
  type GameDoc,
  GameDocSchema,
  localDateOf,
  type PawnlyEvent,
  type Session,
  type SyncResponse,
  validateEvent,
} from '@pawnly/core'
import { vi } from 'vitest'
import { fixtureContent } from '../../test/fixture-content'

/**
 * Apoio de teste (não é teste): um servidor de contas de mentira para os
 * testes de tela e de sync. Fica na frente da api falsa de `test/harness` e
 * atende as rotas de contas, sync e partida do contrato /v1, guardando os
 * eventos por conta e recalculando o estado com as funções do core, como a
 * api de verdade faz. O que não é dele (conteúdo) segue para a api falsa.
 *
 *   const api = installFakeApi()
 *   const backend = installFakeBackend()
 *   await renderApp('/app/entrar', { api })
 */

export interface FakeUser {
  id: string
  email: string
  password: string | null
  google: boolean
  createdAt: string
  events: Map<string, PawnlyEvent>
  game: GameDoc | null
}

export interface BackendCall {
  method: string
  path: string
  body: unknown
  token: string | null
}

export interface FakeBackend {
  /** Todo pedido que chegou às rotas de conta, sync e partida. */
  calls: BackendCall[]
  users: Map<string, FakeUser>
  /** Cria uma conta direto no servidor. Sem senha, é conta só do Google. */
  addUser(email: string, password?: string | null): FakeUser
  /** Abre uma sessão para a conta, como se ela tivesse entrado em outro lugar. */
  openSession(user: FakeUser, expiresAt?: string): Session
  /** Encerra todas as sessões (o servidor passa a responder 401). */
  endSessions(user: FakeUser): void
  /** Eventos que a conta já tem no servidor (feitos em outro aparelho). */
  addEvents(user: FakeUser, events: PawnlyEvent[]): void
  userByEmail(email: string): FakeUser | undefined
  /** Sem rede: todo pedido falha sem resposta, inclusive os de conteúdo. */
  offline: boolean
  /** O servidor grava o próximo sync, mas a resposta se perde no caminho. */
  loseNextSyncResponse(): void
  /** Faz os próximos `times` pedidos a um caminho responderem um erro. */
  failNext(path: string, status: number, code: string, times?: number, details?: Record<string, unknown>): void
  /** Segura os pedidos a um caminho até `release()` ser chamado. */
  hold(path: string): { release(): void }
  /** `GET /v1/auth/providers`. */
  google: boolean
  /** Códigos de uso único da volta do Google. */
  addGoogleCode(code: string, user: FakeUser, created: boolean): void
  syncCount(): number
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

function failure(status: number, code: string, details?: Record<string, unknown>): Response {
  return json(status, { error: details ? { code, message: code, details } : { code, message: code } })
}

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000

export function installFakeBackend(content: Content = fixtureContent()): FakeBackend {
  const next = globalThis.fetch
  const users = new Map<string, FakeUser>()
  const tokens = new Map<string, { userId: string; expiresAt: string }>()
  const googleCodes = new Map<string, { userId: string; created: boolean }>()
  const failures = new Map<string, { status: number; code: string; times: number; details?: Record<string, unknown> }>()
  const held = new Map<string, Promise<void>>()
  const calls: BackendCall[] = []
  let loseSync = false
  const trail = toTrailView(content)

  const byId = (id: string): FakeUser | undefined => [...users.values()].find((user) => user.id === id)

  const openSession = (user: FakeUser, expiresAt = new Date(Date.now() + THIRTY_DAYS_MS).toISOString()): Session => {
    const token = `tok-${crypto.randomUUID()}-${crypto.randomUUID()}`.slice(0, 43).padEnd(43, 'x')
    tokens.set(token, { userId: user.id, expiresAt })
    return { token, expiresAt, user: { id: user.id, email: user.email } }
  }

  const addUser = (email: string, password: string | null = 'senha-de-teste-1'): FakeUser => {
    const user: FakeUser = {
      id: crypto.randomUUID(),
      email: email.toLowerCase(),
      password,
      google: password === null,
      createdAt: new Date().toISOString(),
      events: new Map(),
      game: null,
    }
    users.set(user.email, user)
    return user
  }

  const progressOf = (user: FakeUser, tz: string): Pick<SyncResponse, 'state' | 'snapshot'> => {
    const state = foldEvents([...user.events.values()])
    const snapshot = buildSnapshot(state, { today: localDateOf(new Date(), tz), trail, openings: content.openings })
    return { state, snapshot }
  }

  const backend: FakeBackend = {
    calls,
    users,
    addUser,
    openSession,
    endSessions(user) {
      for (const [token, session] of tokens) if (session.userId === user.id) tokens.delete(token)
    },
    addEvents(user, events) {
      for (const event of events) user.events.set(event.id, event)
    },
    userByEmail: (email) => users.get(email.toLowerCase()),
    offline: false,
    loseNextSyncResponse() {
      loseSync = true
    },
    failNext(path, status, code, times = 1, details) {
      failures.set(path, details ? { status, code, times, details } : { status, code, times })
    },
    hold(path) {
      let release: () => void = () => {}
      held.set(
        path,
        new Promise<void>((resolve) => {
          release = resolve
        }),
      )
      return {
        release() {
          held.delete(path)
          release()
        },
      }
    },
    google: false,
    addGoogleCode(code, user, created) {
      googleCodes.set(code, { userId: user.id, created })
    },
    syncCount: () => calls.filter((call) => call.path === '/v1/sync').length,
  }

  const handle = async (
    method: string,
    path: string,
    body: unknown,
    token: string | null,
  ): Promise<Response | null> => {
    const key = `${method} ${path}`
    const session = token === null ? undefined : tokens.get(token)
    const user = session && Date.parse(session.expiresAt) > Date.now() ? byId(session.userId) : undefined
    const data = (body ?? {}) as Record<string, unknown>

    switch (key) {
      case 'GET /v1/auth/providers':
        return json(200, { google: backend.google })
      case 'POST /v1/auth/signup': {
        const email = String(data.email ?? '').toLowerCase()
        if (users.has(email)) return failure(422, 'signup_failed')
        const created = addUser(email, String(data.password))
        return json(201, openSession(created))
      }
      case 'POST /v1/auth/login': {
        const found = users.get(String(data.email ?? '').toLowerCase())
        if (!found || found.password === null || found.password !== data.password) {
          return failure(401, 'invalid_credentials')
        }
        return json(200, openSession(found))
      }
      case 'POST /v1/auth/google/finish': {
        const handoff = googleCodes.get(String(data.code))
        googleCodes.delete(String(data.code))
        const found = handoff ? byId(handoff.userId) : undefined
        if (!handoff || !found) return failure(401, 'invalid_code')
        return json(200, { ...openSession(found), created: handoff.created })
      }
    }

    const guarded = ['/v1/auth/logout', '/v1/me', '/v1/me/password', '/v1/sync', '/v1/me/game']
    if (!guarded.includes(path)) return null
    if (!user) return failure(401, 'invalid_token')

    switch (key) {
      case 'POST /v1/auth/logout':
        if (token !== null) tokens.delete(token)
        return new Response(null, { status: 204 })
      case 'GET /v1/me':
        return json(200, {
          user: {
            id: user.id,
            email: user.email,
            createdAt: user.createdAt,
            hasPassword: user.password !== null,
            google: user.google,
          },
        })
      case 'PUT /v1/me/password': {
        if (user.password !== null && data.currentPassword !== user.password) {
          return failure(401, 'invalid_credentials')
        }
        user.password = String(data.password)
        for (const [other, open] of tokens) if (open.userId === user.id && other !== token) tokens.delete(other)
        return new Response(null, { status: 204 })
      }
      case 'DELETE /v1/me':
        if (data.confirm !== true) return failure(400, 'validation_error')
        users.delete(user.email)
        backend.endSessions(user)
        return new Response(null, { status: 204 })
      case 'POST /v1/sync': {
        const accepted: string[] = []
        const rejected: { id: string; code: 'invalid_event' }[] = []
        for (const raw of (data.events ?? []) as { id: string }[]) {
          const checked = validateEvent(raw)
          if (checked.ok) {
            if (!user.events.has(checked.event.id)) user.events.set(checked.event.id, checked.event)
            accepted.push(checked.event.id)
          } else {
            rejected.push({ id: raw.id, code: 'invalid_event' })
          }
        }
        if (loseSync) {
          loseSync = false
          throw new TypeError('Failed to fetch')
        }
        return json(200, { accepted, rejected, ...progressOf(user, String(data.tz ?? 'UTC')) })
      }
      case 'GET /v1/me/game':
        return json(200, { game: user.game })
      case 'PUT /v1/me/game': {
        const doc = GameDocSchema.parse(data)
        const applied = user.game === null || user.game.updatedAt < doc.updatedAt
        if (applied) user.game = doc
        return json(200, { game: user.game, applied })
      }
    }
    return null
  }

  const fetchWithBackend = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    const method = (init?.method ?? 'GET').toUpperCase()
    const path = url.split('?')[0] as string
    if (backend.offline) throw new TypeError('Failed to fetch')

    const waiting = held.get(path)
    if (waiting) await waiting

    const headers = new Headers(init?.headers)
    const authorization = headers.get('authorization')
    const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : null
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined

    const failing = failures.get(path)
    if (failing) {
      failing.times--
      if (failing.times <= 0) failures.delete(path)
      calls.push({ method, path, body, token })
      return failure(failing.status, failing.code, failing.details)
    }

    const isMine = /^\/v1\/(auth|me|sync)(\/|$)/.test(path)
    if (isMine) calls.push({ method, path, body, token })
    const answer = isMine ? await handle(method, path, body, token) : null
    return answer ?? next(input, init)
  }

  vi.stubGlobal('fetch', vi.fn(fetchWithBackend))
  return backend
}
