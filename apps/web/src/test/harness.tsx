import { type Content, loadContent, toOpeningList, toTrailView } from '@pawnly/content'
import { act, type RenderResult, render, screen } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { createMemoryRouter } from 'react-router'
import { vi } from 'vitest'
import { App } from '../app/App'
import { registry as appRegistry, type Registry } from '../app/registry'
import { buildRoutes } from '../app/routes'
import { contentCache, loadProgressContent } from '../lib/content'
import { reloadSettings } from '../lib/settings'
import { store } from '../lib/store'
import { fixtureContent } from './fixture-content'

/**
 * Apoio para os testes de tela: sobe o app inteiro (casca, registro, store
 * sobre IndexedDB falso) num roteador em memória, com uma api falsa que serve
 * um conteúdo fixo. Cada teste começa como um convidado novo.
 */

export interface FakeCall {
  method: string
  url: string
  body: unknown
}

export interface FakeApi {
  /** Todo pedido que a tela fez. */
  calls: FakeCall[]
  /** Faz uma rota falhar: `fail('/v1/content/trail', 503)`. `null` volta ao normal. */
  fail(path: string, status: number | 'network' | null): void
  /** Responde uma rota com um corpo próprio: `respond('GET /v1/me', 200, {...})`. */
  respond(key: string, status: number, body?: unknown): void
}

let real: Content | undefined

/**
 * O conteúdo fixo dos testes (`fixture-content.ts`): as lições `o-peao` e
 * `o-cavalo` no Iniciante e `a-torre` no Intermediário. É o que a api falsa serve.
 */
export function content(): Content {
  return fixtureContent()
}

/** O conteúdo de verdade de `packages/content`, lido uma vez. Muda a cada slice: não cite textos dele num teste. */
export function realContent(): Content {
  real ??= loadContent()
  return real
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

function errorBody(code: string, message: string) {
  return { error: { code, message } }
}

/** Troca o `fetch` por uma api falsa com as rotas de conteúdo. As outras respondem 501, como no S1. */
export function installFakeApi(source: Content = content()): FakeApi {
  const calls: FakeCall[] = []
  const failures = new Map<string, number | 'network'>()
  const custom = new Map<string, { status: number; body: unknown }>()

  const handler = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    const method = (init?.method ?? 'GET').toUpperCase()
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    calls.push({ method, url, body })
    const path = url.split('?')[0] as string

    const failure = failures.get(path)
    if (failure === 'network') throw new TypeError('Failed to fetch')
    if (failure !== undefined) return json(failure, errorBody(failure === 404 ? 'not_found' : 'unavailable', 'fake'))

    const answer = custom.get(`${method} ${path}`)
    if (answer) return answer.status === 204 ? new Response(null, { status: 204 }) : json(answer.status, answer.body)

    if (method === 'GET' && path === '/v1/health') return json(200, { status: 'ok', db: 'ok', version: 'test' })
    if (method === 'GET' && path === '/v1/content/trail') return json(200, toTrailView(source))
    if (method === 'GET' && path === '/v1/content/openings') return json(200, toOpeningList(source))
    if (method === 'GET' && path === '/v1/content/roadmap') {
      return source.roadmap ? json(200, source.roadmap) : json(404, errorBody('not_found', 'Roadmap not found'))
    }
    const lesson = /^\/v1\/content\/lessons\/([^/]+)$/.exec(path)
    if (method === 'GET' && lesson) {
      const found = source.lessons[decodeURIComponent(lesson[1] as string)]
      return found ? json(200, found) : json(404, errorBody('not_found', 'Lesson not found'))
    }
    const opening = /^\/v1\/content\/openings\/([^/]+)$/.exec(path)
    if (method === 'GET' && opening) {
      const found = source.openings.find((item) => item.id === decodeURIComponent(opening[1] as string))
      return found ? json(200, found) : json(404, errorBody('not_found', 'Opening not found'))
    }
    return json(501, errorBody('not_implemented', 'Not implemented'))
  }

  vi.stubGlobal('fetch', vi.fn(handler))
  return {
    calls,
    fail(path, status) {
      if (status === null) failures.delete(path)
      else failures.set(path, status)
    },
    respond(key, status, body) {
      custom.set(key, { status, body })
    },
  }
}

export interface RenderAppOptions {
  /** O conteúdo que a api falsa serve. Padrão: o fixo dos testes (`content()`). */
  content?: Content
  /** O registro de features. Padrão: o do app. */
  registry?: Registry
  /** Uma api falsa já montada (com falhas preparadas, por exemplo). */
  api?: FakeApi
  /**
   * Prepara o progresso do convidado antes de a tela subir: recebe o store já
   * aberto e registra atividades com `store.appendEvent`.
   */
  seed?: (seedStore: typeof store) => Promise<void>
}

export interface AppHarness extends RenderResult {
  user: UserEvent
  api: FakeApi
  router: ReturnType<typeof createMemoryRouter>
  /** O caminho atual do roteador. */
  path(): string
}

/**
 * Sobe o app em `path` como um convidado novo: banco vazio, ajustes padrão,
 * conteúdo servido pela api falsa. Devolve o `user` do testing-library.
 */
export async function renderApp(path = '/app', options: RenderAppOptions = {}): Promise<AppHarness> {
  const api = options.api ?? installFakeApi(options.content)
  contentCache.clear()
  reloadSettings()
  await store.open('guest')
  await options.seed?.(store)
  void loadProgressContent()

  const registry = options.registry ?? appRegistry
  const router = createMemoryRouter(buildRoutes(registry), { initialEntries: [path] })
  const user = userEvent.setup()
  let view!: RenderResult
  await act(async () => {
    view = render(<App router={router} registry={registry} />)
  })
  return { ...view, user, api, router, path: () => router.state.location.pathname }
}

/** A casa do tabuleiro que está na tela. */
export function square(name: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(`[role="grid"] [data-sq="${name}"]`)
  if (!found) throw new Error(`não há a casa ${name} na tela`)
  return found
}

/** Joga um lance tocando na origem e no destino, como a pessoa faz. */
export async function playMove(user: UserEvent, from: string, to: string): Promise<void> {
  await user.click(square(from))
  await user.click(square(to))
}

/** A peça que o tabuleiro desenha na casa (`wn`, `bp`...), ou `null`. */
export function pieceOn(name: string): string | null {
  return document.querySelector(`[data-p="${name}"]`)?.getAttribute('data-piece') ?? null
}

/**
 * Liga o relógio falso para medir tempo de tela (LES-03, PUZ-02) e devolve um
 * `user` que anda com ele. Chame depois de a tela estar montada: os `findBy`
 * do testing-library esperam com o relógio de verdade. Só `setTimeout`, `Date`
 * e `performance` são trocados; o IndexedDB falso segue andando sozinho.
 * Desfaça com `vi.useRealTimers()` e `vi.unstubAllGlobals()` no `afterEach`.
 */
export function freezeTimers(): UserEvent {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] })
  // O testing-library só reconhece relógio falso pelo global `jest`; sem isto, todo gesto trava.
  vi.stubGlobal('jest', { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) })
  return userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) })
}

/** Digita um lance no campo "Digite o lance" e envia. */
export async function typeMove(user: UserEvent, text: string): Promise<void> {
  const field = screen.getByLabelText('Digite o lance')
  await user.clear(field)
  await user.type(field, `${text}{Enter}`)
}
