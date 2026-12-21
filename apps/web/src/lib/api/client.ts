import { ERROR_CODES, type ErrorCode, type RouteDef, type RouteInput, type RouteOutput, routePath } from '@pawnly/core'

/**
 * Cliente da API. A web só fala com `/v1`, na mesma origem (API-01): o caminho
 * vem sempre do contrato (`ROUTES` do core) e nunca leva domínio.
 */

/** Códigos de erro da API mais os que só existem no aparelho. */
export type ApiErrorCode = ErrorCode | 'network'

export class ApiError extends Error {
  /** Status HTTP; 0 quando o pedido nem chegou (sem rede). */
  readonly status: number
  /** A tela traduz por este código (UI-03). */
  readonly code: ApiErrorCode
  readonly details?: Record<string, unknown>

  constructor(status: number, code: ApiErrorCode, message: string, details?: Record<string, unknown>) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    if (details !== undefined) this.details = details
  }
}

export interface AuthHooks {
  /** O token da sessão, ou `null` para convidado. */
  getToken: () => string | null
  /** Chamado quando uma rota com sessão responde 401 (sessão vencida ou encerrada). */
  onUnauthorized: () => void
}

let auth: AuthHooks = { getToken: () => null, onUnauthorized: () => {} }

/** A sessão (S6) registra aqui de onde vem o token. Sem registro, todo pedido é de convidado. */
export function configureAuth(hooks: AuthHooks): void {
  auth = hooks
}

function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === 'string' && (ERROR_CODES as readonly string[]).includes(value)
}

async function errorFrom(response: Response): Promise<ApiError> {
  let body: unknown
  try {
    body = await response.json()
  } catch {
    body = undefined
  }
  const error = (body as { error?: { code?: unknown; message?: unknown; details?: unknown } } | undefined)?.error
  if (error !== undefined && isErrorCode(error.code)) {
    return new ApiError(
      response.status,
      error.code,
      typeof error.message === 'string' ? error.message : error.code,
      typeof error.details === 'object' && error.details !== null
        ? (error.details as Record<string, unknown>)
        : undefined,
    )
  }
  // Resposta que não veio da api (proxy fora do ar, por exemplo).
  const code: ErrorCode =
    response.status === 404
      ? 'not_found'
      : response.status === 429
        ? 'rate_limited'
        : response.status === 503 || response.status === 502 || response.status === 504
          ? 'unavailable'
          : 'internal'
  return new ApiError(response.status, code, `HTTP ${response.status}`)
}

function queryString(query: unknown): string {
  if (query === undefined || query === null) return ''
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query as Record<string, unknown>)) {
    if (value !== undefined && value !== null) params.set(key, String(value))
  }
  const text = params.toString()
  return text === '' ? '' : `?${text}`
}

export interface CallOptions {
  signal?: AbortSignal
}

/**
 * Chama uma rota do contrato e devolve o corpo de sucesso. Falha sempre com
 * `ApiError`: com o código da api, ou `network` quando não houve resposta.
 */
export async function callApi<R extends RouteDef>(
  route: R,
  input: Partial<RouteInput<R>> = {},
  options: CallOptions = {},
): Promise<RouteOutput<R>> {
  const url = routePath(route.url, input.params as Record<string, string> | undefined) + queryString(input.query)
  const headers: Record<string, string> = { Accept: 'application/json' }
  const init: RequestInit = { method: route.method, headers, credentials: 'same-origin' }
  if (options.signal) init.signal = options.signal
  if (input.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    init.body = JSON.stringify(input.body)
  }
  if (route.auth) {
    const token = auth.getToken()
    if (token !== null) headers.Authorization = `Bearer ${token}`
  }

  let response: Response
  try {
    response = await fetch(url, init)
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError(0, 'network', error instanceof Error ? error.message : 'network error')
  }

  if (!response.ok) {
    const failure = await errorFrom(response)
    if (route.auth && failure.status === 401) auth.onUnauthorized()
    throw failure
  }
  if (response.status === 204) return undefined as RouteOutput<R>
  try {
    return (await response.json()) as RouteOutput<R>
  } catch {
    throw new ApiError(response.status, 'internal', 'response is not JSON')
  }
}
