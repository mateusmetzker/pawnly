import { ROUTES } from '@pawnly/core'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, callApi, configureAuth } from './index'

function respond(status: number, body?: unknown, contentType = 'application/json') {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
    body === undefined
      ? new Response(null, { status })
      : new Response(typeof body === 'string' ? body : JSON.stringify(body), {
          status,
          headers: { 'content-type': contentType },
        }),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function failure(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise
  } catch (error) {
    if (error instanceof ApiError) return error
    throw error
  }
  throw new Error('a chamada devia ter falhado')
}

describe('cliente da api', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    configureAuth({ getToken: () => null, onUnauthorized: () => {} })
  })

  it('API-01 chama as rotas do contrato sob /v1, na mesma origem', async () => {
    const fetchMock = respond(200, { levels: [] })
    await callApi(ROUTES.contentTrail)
    await callApi(ROUTES.contentLesson, { params: { id: 'o-peao' } })
    await callApi(ROUTES.puzzlesNext, { query: { rating: 640, count: 5, exclude: 'a,b' } })
    const urls = fetchMock.mock.calls.map(([url]) => url)
    expect(urls).toEqual([
      '/v1/content/trail',
      '/v1/content/lessons/o-peao',
      '/v1/puzzles/next?rating=640&count=5&exclude=a%2Cb',
    ])
    for (const url of urls) expect(url.startsWith('/v1/')).toBe(true)
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ method: 'GET', credentials: 'same-origin' })
  })

  it('API-01 devolve o corpo de sucesso da rota', async () => {
    const trail = { levels: [{ id: 'iniciante', title: 'Iniciante', lessons: [] }] }
    respond(200, trail)
    await expect(callApi(ROUTES.contentTrail)).resolves.toEqual(trail)
  })

  it('API-01 manda o corpo em JSON e trata o 204 como sucesso sem corpo', async () => {
    const fetchMock = respond(204)
    configureAuth({ getToken: () => 'tok', onUnauthorized: () => {} })
    await expect(callApi(ROUTES.meDelete, { body: { confirm: true } })).resolves.toBeUndefined()
    const init = fetchMock.mock.calls[0]?.[1]
    expect(init?.method).toBe('DELETE')
    expect(init?.body).toBe('{"confirm":true}')
    expect(init?.headers).toMatchObject({ 'Content-Type': 'application/json', Authorization: 'Bearer tok' })
  })

  it('API-01 o erro da api vira ApiError com o status, o código e os detalhes', async () => {
    respond(429, {
      error: { code: 'too_many_attempts', message: 'Too many attempts', details: { retryAfterSec: 900 } },
    })
    const error = await failure(callApi(ROUTES.authLogin, { body: { email: 'a@b.co', password: 'x' } }))
    expect(error).toMatchObject({ status: 429, code: 'too_many_attempts', details: { retryAfterSec: 900 } })
  })

  it('API-01 resposta de erro que não veio da api ganha um código pelo status', async () => {
    respond(503, '<html>offline</html>', 'text/html')
    expect(await failure(callApi(ROUTES.contentTrail))).toMatchObject({ status: 503, code: 'unavailable' })
    respond(404, 'nada', 'text/plain')
    expect(await failure(callApi(ROUTES.contentTrail))).toMatchObject({ status: 404, code: 'not_found' })
    respond(500, { qualquer: 'coisa' })
    expect(await failure(callApi(ROUTES.contentTrail))).toMatchObject({ status: 500, code: 'internal' })
  })

  it('API-01 sem rede, o erro tem o código network e status 0', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      }),
    )
    expect(await failure(callApi(ROUTES.contentTrail))).toMatchObject({ status: 0, code: 'network' })
  })

  it('API-01 só as rotas com sessão levam o token; um 401 nelas avisa a sessão', async () => {
    const onUnauthorized = vi.fn()
    configureAuth({ getToken: () => 'segredo', onUnauthorized })

    const open = respond(200, { levels: [] })
    await callApi(ROUTES.contentTrail)
    expect(open.mock.calls[0]?.[1]?.headers).not.toHaveProperty('Authorization')
    expect(onUnauthorized).not.toHaveBeenCalled()

    const closed = respond(401, { error: { code: 'invalid_token', message: 'Invalid token' } })
    const error = await failure(callApi(ROUTES.me))
    expect(closed.mock.calls[0]?.[1]?.headers).toMatchObject({ Authorization: 'Bearer segredo' })
    expect(error).toMatchObject({ status: 401, code: 'invalid_token' })
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
  })

  it('API-01 falta de parâmetro de caminho é erro de quem chama, antes de qualquer pedido', async () => {
    const fetchMock = respond(200, {})
    await expect(callApi(ROUTES.contentLesson)).rejects.toThrow(/id/)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
