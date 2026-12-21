import type { z } from 'zod'
import {
  DeleteMeBodySchema,
  ErrorBodySchema,
  GamePutResponseSchema,
  GameResponseSchema,
  GoogleCallbackQuerySchema,
  GoogleFinishBodySchema,
  GoogleFinishResponseSchema,
  GoogleStartQuerySchema,
  HealthResponseSchema,
  LessonParamsSchema,
  LoginBodySchema,
  MeResponseSchema,
  OpeningListSchema,
  OpeningParamsSchema,
  PasswordBodySchema,
  ProvidersResponseSchema,
  PuzzlesNextQuerySchema,
  PuzzlesNextResponseSchema,
  SessionSchema,
  SignupBodySchema,
  SyncBodySchema,
  SyncResponseSchema,
  TrailViewSchema,
} from './api'
import { LessonSchema, OpeningSchema, RoadmapSchema } from './content'
import { GameDocSchema } from './game'

/**
 * As rotas de /v1, uma vez só. A api registra cada rota a partir daqui (schema
 * e guarda de sessão), o OpenAPI sai daqui, e o cliente da web chama por aqui.
 * Um módulo da api não escreve schema próprio: assim o `openapi/pawnly-v1.json`
 * commitado não muda quando um slice troca o 501 pela implementação.
 */

export const API_PREFIX = '/v1'

export type RateBucket = 'none' | 'public' | 'auth' | 'account'

export interface RouteDef {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE'
  /** Caminho no formato do Fastify, com `:param`. */
  url: `/v1/${string}`
  /** Módulo da api que serve a rota (`apps/api/src/modules/<module>/`). */
  module: 'health' | 'content' | 'puzzles' | 'auth' | 'account' | 'sync' | 'game'
  summary: string
  /** Exige `Authorization: Bearer`. O id da conta vem só da sessão (N3). */
  auth: boolean
  rate: RateBucket
  params?: z.ZodType
  query?: z.ZodType
  body?: z.ZodType
  /** Respostas por status. Status sem corpo (204, 302) ficam fora. */
  response: Record<number, z.ZodType>
  /** Status de sucesso sem corpo. */
  empty?: 204 | 302
}

const error = ErrorBodySchema

export const ROUTES = {
  health: {
    method: 'GET',
    url: '/v1/health',
    module: 'health',
    summary: 'Saúde da api e do banco',
    auth: false,
    rate: 'none',
    response: { 200: HealthResponseSchema, 503: error },
  },
  contentTrail: {
    method: 'GET',
    url: '/v1/content/trail',
    module: 'content',
    summary: 'A trilha de lições, na ordem do conteúdo',
    auth: false,
    rate: 'public',
    response: { 200: TrailViewSchema },
  },
  contentLesson: {
    method: 'GET',
    url: '/v1/content/lessons/:id',
    module: 'content',
    summary: 'Uma lição com os seus passos',
    auth: false,
    rate: 'public',
    params: LessonParamsSchema,
    response: { 200: LessonSchema, 404: error },
  },
  contentOpenings: {
    method: 'GET',
    url: '/v1/content/openings',
    module: 'content',
    summary: 'As aberturas e os nomes das variações',
    auth: false,
    rate: 'public',
    response: { 200: OpeningListSchema },
  },
  contentOpening: {
    method: 'GET',
    url: '/v1/content/openings/:id',
    module: 'content',
    summary: 'Uma abertura com as linhas e as explicações',
    auth: false,
    rate: 'public',
    params: OpeningParamsSchema,
    response: { 200: OpeningSchema, 404: error },
  },
  contentRoadmap: {
    method: 'GET',
    url: '/v1/content/roadmap',
    module: 'content',
    summary: 'O roteiro do zero a Grande Mestre',
    auth: false,
    rate: 'public',
    response: { 200: RoadmapSchema, 404: error },
  },
  puzzlesNext: {
    method: 'GET',
    url: '/v1/puzzles/next',
    module: 'puzzles',
    summary: 'Um lote de quebra-cabeças a até 100 pontos do rating',
    auth: false,
    rate: 'public',
    query: PuzzlesNextQuerySchema,
    response: { 200: PuzzlesNextResponseSchema, 400: error },
  },
  authProviders: {
    method: 'GET',
    url: '/v1/auth/providers',
    module: 'auth',
    summary: 'Quais formas de entrar estão ligadas',
    auth: false,
    rate: 'auth',
    response: { 200: ProvidersResponseSchema },
  },
  authSignup: {
    method: 'POST',
    url: '/v1/auth/signup',
    module: 'auth',
    summary: 'Cria a conta e já entra',
    auth: false,
    rate: 'auth',
    body: SignupBodySchema,
    response: { 201: SessionSchema, 400: error, 422: error },
  },
  authLogin: {
    method: 'POST',
    url: '/v1/auth/login',
    module: 'auth',
    summary: 'Entra com e-mail e senha',
    auth: false,
    rate: 'auth',
    body: LoginBodySchema,
    response: { 200: SessionSchema, 401: error, 429: error },
  },
  authGoogleStart: {
    method: 'GET',
    url: '/v1/auth/google/start',
    module: 'auth',
    summary: 'Começa o login com o Google: redireciona para o provedor',
    auth: false,
    rate: 'auth',
    query: GoogleStartQuerySchema,
    response: { 404: error },
    empty: 302,
  },
  authGoogleCallback: {
    method: 'GET',
    url: '/v1/auth/google/callback',
    module: 'auth',
    summary: 'Volta do provedor: redireciona para a web com um código de uso único',
    auth: false,
    rate: 'auth',
    query: GoogleCallbackQuerySchema,
    response: {},
    empty: 302,
  },
  authGoogleFinish: {
    method: 'POST',
    url: '/v1/auth/google/finish',
    module: 'auth',
    summary: 'Troca o código de uso único pela sessão',
    auth: false,
    rate: 'auth',
    body: GoogleFinishBodySchema,
    response: { 200: GoogleFinishResponseSchema, 401: error },
  },
  authLogout: {
    method: 'POST',
    url: '/v1/auth/logout',
    module: 'auth',
    summary: 'Encerra a sessão do token',
    auth: true,
    rate: 'auth',
    response: { 401: error },
    empty: 204,
  },
  me: {
    method: 'GET',
    url: '/v1/me',
    module: 'account',
    summary: 'A conta da sessão',
    auth: true,
    rate: 'account',
    response: { 200: MeResponseSchema, 401: error },
  },
  mePassword: {
    method: 'PUT',
    url: '/v1/me/password',
    module: 'account',
    summary: 'Troca ou define a senha e encerra as outras sessões',
    auth: true,
    rate: 'auth',
    body: PasswordBodySchema,
    response: { 400: error, 401: error },
    empty: 204,
  },
  meDelete: {
    method: 'DELETE',
    url: '/v1/me',
    module: 'account',
    summary: 'Exclui a conta e todo o progresso',
    auth: true,
    rate: 'account',
    body: DeleteMeBodySchema,
    response: { 400: error, 401: error },
    empty: 204,
  },
  sync: {
    method: 'POST',
    url: '/v1/sync',
    module: 'sync',
    summary: 'Envia eventos e recebe o estado recalculado',
    auth: true,
    rate: 'account',
    body: SyncBodySchema,
    response: { 200: SyncResponseSchema, 400: error, 401: error },
  },
  meGameGet: {
    method: 'GET',
    url: '/v1/me/game',
    module: 'game',
    summary: 'A partida guardada da conta',
    auth: true,
    rate: 'account',
    response: { 200: GameResponseSchema, 401: error },
  },
  meGamePut: {
    method: 'PUT',
    url: '/v1/me/game',
    module: 'game',
    summary: 'Guarda a partida se for mais nova que a guardada',
    auth: true,
    rate: 'account',
    body: GameDocSchema,
    response: { 200: GamePutResponseSchema, 400: error, 401: error },
  },
} as const satisfies Record<string, RouteDef>

export type RouteName = keyof typeof ROUTES
export type RouteOf<N extends RouteName> = (typeof ROUTES)[N]

type InferOr<T, Fallback> = T extends z.ZodType ? z.infer<T> : Fallback
type InputOr<T, Fallback> = T extends z.ZodType ? z.input<T> : Fallback

/** O que quem chama precisa passar para a rota. */
export interface RouteInput<R extends RouteDef> {
  params: InputOr<R['params'], undefined>
  query: InputOr<R['query'], undefined>
  body: InputOr<R['body'], undefined>
}

type SuccessStatus = 200 | 201
/** O corpo da resposta de sucesso da rota, ou `undefined` quando ela não tem corpo. */
export type RouteOutput<R extends RouteDef> = {
  [S in keyof R['response'] & SuccessStatus]: InferOr<R['response'][S], never>
}[keyof R['response'] & SuccessStatus] extends infer Out
  ? [Out] extends [never]
    ? undefined
    : Out
  : never

/** Troca os `:param` do caminho pelos valores. */
export function routePath(url: string, params?: Record<string, string>): string {
  return url.replace(/:([A-Za-z0-9_]+)/g, (_, name: string) => {
    const value = params?.[name]
    if (value === undefined) throw new Error(`missing route param: ${name}`)
    return encodeURIComponent(value)
  })
}
