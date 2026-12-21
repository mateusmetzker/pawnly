import { ErrorBodySchema, GoogleFinishResponseSchema } from '@pawnly/core'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Db } from '../../db'
import { migratedDb, startTestApp } from '../../test/harness'
import type { OidcClaims } from './oidc'
import {
  bearer,
  type FakeOidc,
  fakeOidc,
  lessonCompleted,
  login,
  MINUTE,
  newEmail,
  OPEN_LIMITS,
  signup,
  sync,
  type TestClock,
  testClock,
} from './test-support'

let db: Db
let app: FastifyInstance
let clock: TestClock
let idp: FakeOidc

beforeAll(async () => {
  db = await migratedDb()
  clock = testClock()
  idp = fakeOidc()
  app = await startTestApp({ db, config: OPEN_LIMITS, clock: clock.now, oidc: idp.provider })
})

afterAll(async () => {
  await app.close()
  await db.close()
})

interface Started {
  /** Para onde a api mandou o navegador. */
  location: URL
  state: string
  /** O cookie que o navegador guardou, como ele o manda de volta. */
  cookie: string
  setCookie: string
}

async function start(query = 'age13=1'): Promise<Started> {
  const response = await app.inject({ method: 'GET', url: `/v1/auth/google/start?${query}` })
  expect(response.statusCode).toBe(302)
  const location = new URL(response.headers.location as string)
  const setCookie = [response.headers['set-cookie']].flat().join('; ')
  return {
    location,
    state: location.searchParams.get('state') ?? '',
    cookie: setCookie.split(';')[0] as string,
    setCookie,
  }
}

/** A volta do provedor para a api, com o cookie que o navegador guardou no início. */
async function callback(started: Started, code: string, overrides: { state?: string; cookie?: string | null } = {}) {
  const state = overrides.state ?? started.state
  const cookie = overrides.cookie === undefined ? started.cookie : overrides.cookie
  const response = await app.inject({
    method: 'GET',
    url: `/v1/auth/google/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`,
    ...(cookie ? { headers: { cookie } } : {}),
  })
  expect(response.statusCode).toBe(302)
  return new URL(response.headers.location as string)
}

function finish(code: string) {
  return app.inject({ method: 'POST', url: '/v1/auth/google/finish', payload: { code } })
}

function person(overrides: Partial<OidcClaims> = {}): OidcClaims & { email: string } {
  const email = newEmail()
  return { sub: `google-${email}`, email, emailVerified: true, ...overrides } as OidcClaims & { email: string }
}

/** O caminho inteiro de quem clica em "Entrar com Google" e volta com sucesso. */
async function signInWithGoogle(claims: OidcClaims, query = 'age13=1') {
  const started = await start(query)
  const back = await callback(started, idp.signIn(claims))
  expect(back.pathname).toBe('/app/conta/retorno')
  const response = await finish(back.searchParams.get('code') ?? '')
  expect(response.statusCode).toBe(200)
  return GoogleFinishResponseSchema.parse(response.json())
}

async function userCount(email: string): Promise<number> {
  const { rows } = await db.query('SELECT 1 FROM users WHERE email = $1', [email])
  return rows.length
}

describe('entrar com o Google', () => {
  it('AUTH-01 sem o Google configurado, o início responde 404 not_found', async () => {
    const plain = await startTestApp({ db, config: OPEN_LIMITS })
    const response = await plain.inject({ method: 'GET', url: '/v1/auth/google/start' })

    expect(response.statusCode).toBe(404)
    expect(ErrorBodySchema.parse(response.json()).error.code).toBe('not_found')
    await plain.close()
  })

  it('AUTH-01 o início manda o navegador ao provedor com state, nonce e PKCE S256, e guarda o state num cookie HttpOnly', async () => {
    const started = await start()

    expect(started.location.origin).toBe('https://idp.pawnly.test')
    expect(started.location.searchParams.get('redirect_uri')).toBe('http://localhost/v1/auth/google/callback')
    expect(started.state.length).toBeGreaterThanOrEqual(20)
    expect(started.location.searchParams.get('nonce')?.length).toBeGreaterThanOrEqual(20)
    expect(started.location.searchParams.get('code_challenge')).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(started.location.searchParams.get('code_challenge_method')).toBe('S256')

    expect(started.cookie).toBe(`pawnly_oauth=${started.state}`)
    expect(started.setCookie).toMatch(/HttpOnly/i)
    expect(started.setCookie).toMatch(/SameSite=Lax/i)
    expect(started.setCookie).toMatch(/Max-Age=600/i)
  })

  it('AUTH-01 quem volta do provedor com e-mail verificado e marcou 13 anos ganha conta nova e sessão', async () => {
    const claims = person()
    const session = await signInWithGoogle(claims)

    expect(session.created).toBe(true)
    expect(session.user.email).toBe(claims.email)
    const mine = await app.inject({ method: 'GET', url: '/v1/me', headers: bearer(session.token) })
    expect(mine.statusCode).toBe(200)
    expect(mine.json().user).toMatchObject({ email: claims.email, hasPassword: false, google: true })
  })

  it('AUTH-01 quem já entrou pelo Google volta para a mesma conta, mesmo sem marcar 13 anos de novo', async () => {
    const claims = person()
    const first = await signInWithGoogle(claims)
    const again = await signInWithGoogle(claims, 'age13=0')

    expect(again.created).toBe(false)
    expect(again.user).toEqual(first.user)
    expect(await userCount(claims.email)).toBe(1)
  })

  it('AUTH-01 sem conta e sem marcar 13 anos, volta para entrar com erro=sem_conta e nada é criado', async () => {
    const claims = person()
    const started = await start('age13=0')
    const back = await callback(started, idp.signIn(claims))

    expect(`${back.origin}${back.pathname}`).toBe('http://localhost/app/entrar')
    expect(back.searchParams.get('erro')).toBe('sem_conta')
    expect(await userCount(claims.email)).toBe(0)
  })

  it('AUTH-01 e-mail não verificado pelo provedor volta com erro=email_nao_verificado e nada é criado', async () => {
    const claims = person({ emailVerified: false })
    const started = await start()
    const back = await callback(started, idp.signIn(claims))

    expect(back.pathname).toBe('/app/entrar')
    expect(back.searchParams.get('erro')).toBe('email_nao_verificado')
    expect(await userCount(claims.email)).toBe(0)
  })

  it('AUTH-01 a volta leva de novo o caminho pedido no início', async () => {
    const started = await start('age13=1&returnTo=%2Fapp%2Fprogresso')
    const back = await callback(started, idp.signIn(person()))

    expect(back.pathname).toBe('/app/conta/retorno')
    expect(back.searchParams.get('returnTo')).toBe('/app/progresso')
  })

  it.each(['https://evil.test/', '//evil.test', 'app'])(
    'AUTH-01 caminho de volta que não é interno ("%s") é recusado no início',
    async (returnTo) => {
      const response = await app.inject({
        method: 'GET',
        url: `/v1/auth/google/start?returnTo=${encodeURIComponent(returnTo)}`,
      })

      expect(response.statusCode).toBe(400)
      expect(response.json().error.code).toBe('validation_error')
    },
  )

  it('AUTH-01 Google com o e-mail de uma conta de senha assume a conta: a senha sai, as sessões caem e o progresso fica', async () => {
    const owner = await signup(app)
    const done = lessonCompleted('torre-anda')
    expect((await sync(app, owner.token, [done])).statusCode).toBe(200)

    const session = await signInWithGoogle({ sub: `google-${owner.email}`, email: owner.email, emailVerified: true })

    expect(session.created).toBe(false)
    expect(session.user).toEqual({ id: owner.user.id, email: owner.email })
    // a senha antiga não entra mais e a sessão antiga caiu
    expect((await login(app, owner.email, owner.password)).statusCode).toBe(401)
    expect((await app.inject({ method: 'GET', url: '/v1/me', headers: bearer(owner.token) })).statusCode).toBe(401)
    // o progresso continua na conta
    const progress = await sync(app, session.token, [])
    expect(progress.json().state.lessons).toEqual({ 'torre-anda': { step: 0, done: true } })
    const mine = await app.inject({ method: 'GET', url: '/v1/me', headers: bearer(session.token) })
    expect(mine.json().user).toMatchObject({ hasPassword: false, google: true })
  })
})

describe('entrar com o Google: o que não pode passar', () => {
  it('AUTH-05 volta sem o cookie do início é recusada e não abre sessão', async () => {
    const claims = person()
    const started = await start()
    const back = await callback(started, idp.signIn(claims), { cookie: null })

    expect(back.pathname).toBe('/app/entrar')
    expect(back.searchParams.get('erro')).toBe('google')
    expect(back.searchParams.has('code')).toBe(false)
    expect(await userCount(claims.email)).toBe(0)
  })

  it('AUTH-05 volta com state diferente do cookie é recusada', async () => {
    const claims = person()
    const mine = await start()
    const other = await start()
    // o state de outra tentativa, com o cookie desta
    const back = await callback(mine, idp.signIn(claims), { state: other.state })

    expect(back.searchParams.get('erro')).toBe('google')
    expect(await userCount(claims.email)).toBe(0)
  })

  it('AUTH-05 a mesma volta não vale duas vezes', async () => {
    const claims = person()
    const started = await start()
    const first = await callback(started, idp.signIn(claims))
    expect(first.pathname).toBe('/app/conta/retorno')

    const replay = await callback(started, idp.signIn(claims))
    expect(replay.pathname).toBe('/app/entrar')
    expect(replay.searchParams.get('erro')).toBe('google')
  })

  it('AUTH-05 a tentativa vence em 10 minutos', async () => {
    const claims = person()
    const started = await start()
    clock.advance(10 * MINUTE + 1000)
    const back = await callback(started, idp.signIn(claims))

    expect(back.searchParams.get('erro')).toBe('google')
    expect(await userCount(claims.email)).toBe(0)
  })

  it('AUTH-05 código que o provedor não reconhece volta com erro=google', async () => {
    const started = await start()
    const back = await callback(started, 'codigo-inventado')

    expect(back.pathname).toBe('/app/entrar')
    expect(back.searchParams.get('erro')).toBe('google')
  })

  it('AUTH-05 provedor fora do ar na troca do código volta com erro=google, sem sessão', async () => {
    const claims = person()
    const started = await start()
    idp.failNextExchange()
    const back = await callback(started, idp.signIn(claims))

    expect(back.searchParams.get('erro')).toBe('google')
    expect(await userCount(claims.email)).toBe(0)
  })

  it('AUTH-05 a volta sem código (a pessoa cancelou no provedor) não abre sessão', async () => {
    const started = await start()
    const response = await app.inject({
      method: 'GET',
      url: `/v1/auth/google/callback?error=access_denied&state=${started.state}`,
      headers: { cookie: started.cookie },
    })

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('http://localhost/app/entrar?erro=google')
  })

  it('AUTH-05 o token de sessão nunca passa pela URL: a volta traz só um código de uso único', async () => {
    const started = await start()
    const back = await callback(started, idp.signIn(person()))
    const code = back.searchParams.get('code') ?? ''

    // o código da URL não serve como token
    expect((await app.inject({ method: 'GET', url: '/v1/me', headers: bearer(code) })).statusCode).toBe(401)

    const first = await finish(code)
    expect(first.statusCode).toBe(200)
    const session = GoogleFinishResponseSchema.parse(first.json())
    expect(back.href).not.toContain(session.token)

    // usado uma vez, não vale mais
    const second = await finish(code)
    expect(second.statusCode).toBe(401)
    expect(ErrorBodySchema.parse(second.json()).error.code).toBe('invalid_code')
  })

  it('AUTH-05 o código de uso único vence em 60 segundos', async () => {
    const started = await start()
    const back = await callback(started, idp.signIn(person()))
    clock.advance(61_000)

    const response = await finish(back.searchParams.get('code') ?? '')
    expect(response.statusCode).toBe(401)
    expect(response.json().error.code).toBe('invalid_code')
  })

  it('AUTH-05 código inventado em finish responde 401 invalid_code', async () => {
    const response = await finish('nao-e-um-codigo')

    expect(response.statusCode).toBe(401)
    expect(response.json().error.code).toBe('invalid_code')
  })

  it('AUTH-05 transações e códigos vencidos são apagados na manutenção', async () => {
    await start()
    const pending = await start()
    await callback(pending, idp.signIn(person()))
    clock.advance(11 * MINUTE)
    await app.runMaintenance()

    expect((await db.query('SELECT 1 FROM oauth_tx')).rows).toHaveLength(0)
    expect((await db.query('SELECT 1 FROM oauth_handoff')).rows).toHaveLength(0)
  })
})
