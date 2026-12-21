import { ErrorBodySchema, MeResponseSchema, SessionSchema } from '@pawnly/core'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Db } from '../../db'
import { migratedDb, startTestApp } from '../../test/harness'
import {
  bearer,
  fakeOidc,
  lessonCompleted,
  login,
  newEmail,
  OPEN_LIMITS,
  PASSWORD,
  signup,
  sync,
  type TestAccount,
  type TestClock,
  testClock,
} from '../auth/test-support'

let db: Db
let app: FastifyInstance
let clock: TestClock
const idp = fakeOidc()

beforeAll(async () => {
  db = await migratedDb()
  clock = testClock()
  app = await startTestApp({ db, config: OPEN_LIMITS, clock: clock.now, oidc: idp.provider })
})

afterAll(async () => {
  await app.close()
  await db.close()
})

function me(token: string) {
  return app.inject({ method: 'GET', url: '/v1/me', headers: bearer(token) })
}

function changePassword(token: string, payload: Record<string, unknown>) {
  return app.inject({ method: 'PUT', url: '/v1/me/password', headers: bearer(token), payload })
}

function deleteAccount(token: string, payload: Record<string, unknown>) {
  return app.inject({ method: 'DELETE', url: '/v1/me', headers: bearer(token), payload })
}

/** Uma conta que só entra pelo Google (sem senha), criada pelo caminho do Google. */
async function googleAccount(): Promise<{ token: string; email: string; id: string }> {
  const email = newEmail()
  const started = await app.inject({ method: 'GET', url: '/v1/auth/google/start?age13=1' })
  const state = new URL(started.headers.location as string).searchParams.get('state') ?? ''
  const cookie = [started.headers['set-cookie']].flat().join('; ').split(';')[0] as string
  const code = idp.signIn({ sub: `google-${email}`, email, emailVerified: true })
  const back = await app.inject({
    method: 'GET',
    url: `/v1/auth/google/callback?code=${code}&state=${state}`,
    headers: { cookie },
  })
  const handoff = new URL(back.headers.location as string).searchParams.get('code') ?? ''
  const finished = await app.inject({ method: 'POST', url: '/v1/auth/google/finish', payload: { code: handoff } })
  const session = finished.json() as { token: string; user: { id: string } }
  return { token: session.token, email, id: session.user.id }
}

async function rowsOf(table: string, userId: string): Promise<number> {
  const { rows } = await db.query(`SELECT 1 FROM ${table} WHERE user_id = $1`, [userId])
  return rows.length
}

describe('a conta da sessão', () => {
  it('AUTH-05 /v1/me devolve os dados de quem está na sessão', async () => {
    const account = await signup(app)
    const response = await me(account.token)

    expect(response.statusCode).toBe(200)
    const body = MeResponseSchema.parse(response.json())
    expect(body.user).toEqual({
      id: account.user.id,
      email: account.email,
      createdAt: clock.now().toISOString(),
      hasPassword: true,
      google: false,
    })
    // nada além do contrato: nem hash de senha, nem sessões
    expect(response.body).not.toMatch(/argon2|password_hash|token/)
  })

  it('AUTH-05 com o token de B, /v1/me nunca traz a conta de A', async () => {
    const a = await signup(app)
    const b = await signup(app)

    const response = await me(b.token)

    expect(response.json().user.id).toBe(b.user.id)
    expect(response.body).not.toContain(a.user.id)
    expect(response.body).not.toContain(a.email)
  })

  it('AUTH-05 nenhuma rota da conta aceita o id de outra pessoa: campo a mais é validation_error', async () => {
    const a = await signup(app)
    const b = await signup(app)

    const password = await changePassword(b.token, {
      password: 'outra-senha-1',
      currentPassword: PASSWORD,
      userId: a.user.id,
    })
    const removal = await deleteAccount(b.token, { confirm: true, userId: a.user.id })

    expect(password.statusCode).toBe(400)
    expect(removal.statusCode).toBe(400)
    expect((await me(a.token)).statusCode).toBe(200)
    expect((await me(b.token)).statusCode).toBe(200)
  })
})

describe('trocar a senha', () => {
  it('AUTH-05 com a senha atual certa, a nova passa a valer e a antiga não entra mais', async () => {
    const account = await signup(app)

    const response = await changePassword(account.token, { password: 'senha-nova-2026', currentPassword: PASSWORD })

    expect(response.statusCode).toBe(204)
    expect(response.body).toBe('')
    expect((await login(app, account.email, PASSWORD)).statusCode).toBe(401)
    expect((await login(app, account.email, 'senha-nova-2026')).statusCode).toBe(200)
  })

  it('AUTH-05 trocar a senha encerra as outras sessões da conta e mantém a de quem trocou', async () => {
    const account = await signup(app)
    const other = SessionSchema.parse((await login(app, account.email, PASSWORD)).json())

    expect(
      (await changePassword(account.token, { password: 'senha-nova-2026', currentPassword: PASSWORD })).statusCode,
    ).toBe(204)

    expect((await me(other.token)).statusCode).toBe(401)
    expect((await me(account.token)).statusCode).toBe(200)
  })

  it('AUTH-05 trocar a senha de B não mexe na senha nem nas sessões de A', async () => {
    const a = await signup(app)
    const b = await signup(app)

    expect((await changePassword(b.token, { password: 'senha-nova-de-b', currentPassword: PASSWORD })).statusCode).toBe(
      204,
    )

    expect((await me(a.token)).statusCode).toBe(200)
    expect((await login(app, a.email, PASSWORD)).statusCode).toBe(200)
    expect((await login(app, a.email, 'senha-nova-de-b')).statusCode).toBe(401)
  })

  it.each([
    ['errada', { currentPassword: 'nao-e-a-senha' }],
    ['ausente', {}],
  ])('AUTH-05 com a senha atual %s, responde invalid_credentials e a senha não muda', async (_case, extra) => {
    const account = await signup(app)

    const response = await changePassword(account.token, { password: 'senha-nova-2026', ...extra })

    expect(response.statusCode).toBe(401)
    expect(ErrorBodySchema.parse(response.json()).error.code).toBe('invalid_credentials')
    expect((await login(app, account.email, PASSWORD)).statusCode).toBe(200)
    expect((await login(app, account.email, 'senha-nova-2026')).statusCode).toBe(401)
    // a sessão de quem errou a senha atual continua valendo
    expect((await me(account.token)).statusCode).toBe(200)
  })

  it('AUTH-05 senha nova com menos de 8 caracteres é validation_error', async () => {
    const account = await signup(app)

    const response = await changePassword(account.token, { password: 'curta', currentPassword: PASSWORD })

    expect(response.statusCode).toBe(400)
    expect(response.json().error.code).toBe('validation_error')
    expect((await login(app, account.email, PASSWORD)).statusCode).toBe(200)
  })

  it('AUTH-05 conta só do Google define a primeira senha sem senha atual e passa a entrar com e-mail e senha', async () => {
    const account = await googleAccount()
    expect((await me(account.token)).json().user.hasPassword).toBe(false)

    const response = await changePassword(account.token, { password: 'primeira-senha-1' })

    expect(response.statusCode).toBe(204)
    expect((await me(account.token)).json().user).toMatchObject({ hasPassword: true, google: true })
    const entered = await login(app, account.email, 'primeira-senha-1')
    expect(entered.statusCode).toBe(200)
    expect(entered.json().user.id).toBe(account.id)
  })

  it('API-03 trocar a senha sem token responde 401 invalid_token', async () => {
    const response = await app.inject({
      method: 'PUT',
      url: '/v1/me/password',
      payload: { password: 'senha-nova-2026' },
    })

    expect(response.statusCode).toBe(401)
    expect(response.json().error.code).toBe('invalid_token')
  })
})

describe('excluir a conta', () => {
  async function accountWithEverything(): Promise<TestAccount> {
    const account = await signup(app)
    expect((await sync(app, account.token, [lessonCompleted('torre-anda')])).statusCode).toBe(200)
    const game = {
      gameId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      status: 'in_progress',
      level: 1,
      humanColor: 'white',
      allowTakeback: true,
      moves: ['e2e4'],
      updatedAt: '2026-12-20T15:00:00.000Z',
    }
    expect(
      (await app.inject({ method: 'PUT', url: '/v1/me/game', headers: bearer(account.token), payload: game }))
        .statusCode,
    ).toBe(200)
    return account
  }

  it.each([
    ['sem confirmação', {}],
    ['com a confirmação desligada', { confirm: false }],
  ])('AUTH-06 %s a conta não é excluída', async (_case, payload) => {
    const account = await accountWithEverything()

    const response = await deleteAccount(account.token, payload)

    expect(response.statusCode).toBe(400)
    expect(response.json().error.code).toBe('validation_error')
    expect((await me(account.token)).statusCode).toBe(200)
    expect(await rowsOf('events', account.user.id)).toBe(1)
  })

  it('AUTH-06 confirmada, a exclusão apaga na hora a conta e todo o progresso dela', async () => {
    const account = await accountWithEverything()
    const second = SessionSchema.parse((await login(app, account.email, PASSWORD)).json())

    const response = await deleteAccount(account.token, { confirm: true })

    expect(response.statusCode).toBe(204)
    expect(response.body).toBe('')
    // nada da conta fica no banco
    expect((await db.query('SELECT 1 FROM users WHERE id = $1', [account.user.id])).rows).toHaveLength(0)
    for (const table of ['events', 'sessions', 'identities', 'game_docs']) {
      expect(await rowsOf(table, account.user.id), table).toBe(0)
    }
    // o token deste aparelho e o do outro deixam de valer, e a senha não entra mais
    expect((await me(account.token)).statusCode).toBe(401)
    expect((await me(second.token)).statusCode).toBe(401)
    expect((await login(app, account.email, PASSWORD)).statusCode).toBe(401)
  })

  it('AUTH-06 conta criada pelo Google também é apagada inteira, com a identidade', async () => {
    const account = await googleAccount()
    expect(await rowsOf('identities', account.id)).toBe(1)

    expect((await deleteAccount(account.token, { confirm: true })).statusCode).toBe(204)

    expect(await rowsOf('identities', account.id)).toBe(0)
    expect((await db.query('SELECT 1 FROM users WHERE id = $1', [account.id])).rows).toHaveLength(0)
  })

  it('AUTH-06 excluir a conta de B não toca na conta nem no progresso de A', async () => {
    const a = await accountWithEverything()
    const b = await accountWithEverything()

    expect((await deleteAccount(b.token, { confirm: true })).statusCode).toBe(204)

    expect((await me(a.token)).statusCode).toBe(200)
    expect(await rowsOf('events', a.user.id)).toBe(1)
    expect(await rowsOf('game_docs', a.user.id)).toBe(1)
    const progress = await sync(app, a.token, [])
    expect(progress.json().state.lessons).toEqual({ 'torre-anda': { step: 0, done: true } })
  })

  it('AUTH-06 depois da exclusão, o mesmo e-mail cria uma conta nova, sem o progresso antigo', async () => {
    const account = await accountWithEverything()
    expect((await deleteAccount(account.token, { confirm: true })).statusCode).toBe(204)

    const fresh = await signup(app, { email: account.email })

    expect(fresh.user.id).not.toBe(account.user.id)
    const progress = await sync(app, fresh.token, [])
    expect(progress.json().state.events).toBe(0)
    expect(progress.json().state.lessons).toEqual({})
  })

  it('API-03 excluir a conta sem token responde 401 invalid_token e não apaga nada', async () => {
    const account = await signup(app)
    const response = await app.inject({ method: 'DELETE', url: '/v1/me', payload: { confirm: true } })

    expect(response.statusCode).toBe(401)
    expect(response.json().error.code).toBe('invalid_token')
    expect((await me(account.token)).statusCode).toBe(200)
  })
})
