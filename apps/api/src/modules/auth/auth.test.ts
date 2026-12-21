import { ErrorBodySchema, SessionSchema } from '@pawnly/core'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Db } from '../../db'
import { migratedDb, startTestApp } from '../../test/harness'
import {
  bearer,
  DAY,
  fakeOidc,
  login,
  MINUTE,
  newEmail,
  OPEN_LIMITS,
  PASSWORD,
  signup,
  type TestClock,
  testClock,
} from './test-support'

let db: Db
let app: FastifyInstance
let clock: TestClock

beforeAll(async () => {
  db = await migratedDb()
  clock = testClock()
  app = await startTestApp({ db, config: OPEN_LIMITS, clock: clock.now })
})

afterAll(async () => {
  await app.close()
  await db.close()
})

function me(token: string) {
  return app.inject({ method: 'GET', url: '/v1/me', headers: bearer(token) })
}

function post(url: string, payload: unknown) {
  return app.inject({ method: 'POST', url, payload: payload as object })
}

/** CPU gasta pelo processo durante `run`, em microssegundos. Não depende da carga da máquina como o relógio. */
async function cpuOf(run: () => Promise<unknown>): Promise<number> {
  const start = process.cpuUsage()
  await run()
  const spent = process.cpuUsage(start)
  return spent.user + spent.system
}

describe('criar conta', () => {
  it('AUTH-01 e-mail válido e senha de 8 caracteres criam a conta e já deixam a pessoa dentro', async () => {
    const email = newEmail()
    const response = await post('/v1/auth/signup', { email, password: '12345678', age13: true })

    expect(response.statusCode).toBe(201)
    const session = SessionSchema.parse(response.json())
    expect(session.user.email).toBe(email)

    // a sessão que veio do cadastro já vale
    const mine = await me(session.token)
    expect(mine.statusCode).toBe(200)
    expect(mine.json().user).toMatchObject({ id: session.user.id, email, hasPassword: true, google: false })
  })

  it('AUTH-01 o token é opaco, de 256 bits, e vale 30 dias a partir do cadastro', async () => {
    const before = clock.now().getTime()
    const session = await signup(app)

    // 32 bytes em base64url são 43 caracteres
    expect(session.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(Date.parse(session.expiresAt)).toBe(before + 30 * DAY)
    const other = await signup(app)
    expect(other.token).not.toBe(session.token)
  })

  it('AUTH-01 senha com menos de 8 caracteres é recusada e nenhuma conta é criada', async () => {
    const email = newEmail()
    const response = await post('/v1/auth/signup', { email, password: '1234567', age13: true })

    expect(response.statusCode).toBe(400)
    expect(ErrorBodySchema.parse(response.json()).error.code).toBe('validation_error')
    expect((await login(app, email, '1234567')).statusCode).toBe(401)
    const { rows } = await db.query('SELECT 1 FROM users WHERE email = $1', [email])
    expect(rows).toHaveLength(0)
  })

  it.each(['sem-arroba', 'a@', '@pawnly.test', ''])(
    'AUTH-01 e-mail inválido ("%s") é recusado com validation_error',
    async (email) => {
      const response = await post('/v1/auth/signup', { email, password: PASSWORD, age13: true })

      expect(response.statusCode).toBe(400)
      expect(response.json().error.code).toBe('validation_error')
    },
  )

  it.each([
    ['sem a marca', {}],
    ['com a marca desligada', { age13: false }],
  ])('AUTH-01 sem "Tenho 13 anos ou mais" (%s) a conta não é criada', async (_case, extra) => {
    const email = newEmail()
    const response = await post('/v1/auth/signup', { email, password: PASSWORD, ...extra })

    expect(response.statusCode).toBe(400)
    expect(response.json().error.code).toBe('validation_error')
    const { rows } = await db.query('SELECT 1 FROM users WHERE email = $1', [email])
    expect(rows).toHaveLength(0)
  })

  it('AUTH-01 o e-mail é guardado em minúsculas e a pessoa entra com qualquer caixa', async () => {
    const id = newEmail()
    const typed = id.replace('t-', 'T-').replace('pawnly.test', 'Pawnly.Test')
    const created = await post('/v1/auth/signup', { email: typed, password: PASSWORD, age13: true })

    expect(created.statusCode).toBe(201)
    expect(created.json().user.email).toBe(id)
    expect((await login(app, id.toUpperCase(), PASSWORD)).statusCode).toBe(200)
  })

  it('AUTH-01 a senha fica guardada só como hash argon2id e o token só como SHA-256', async () => {
    const account = await signup(app, { password: 'segredo-de-teste-42' })

    const users = await db.query<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = $1', [
      account.user.id,
    ])
    expect(users.rows[0]?.password_hash).toMatch(/^\$argon2id\$/)
    expect(users.rows[0]?.password_hash).not.toContain('segredo-de-teste-42')

    const sessions = await db.query<{ token_hash: string }>('SELECT token_hash FROM sessions WHERE user_id = $1', [
      account.user.id,
    ])
    expect(sessions.rows).toHaveLength(1)
    expect(sessions.rows[0]?.token_hash).toMatch(/^[0-9a-f]{64}$/)
    expect(sessions.rows[0]?.token_hash).not.toBe(account.token)
  })
})

describe('e-mail já cadastrado', () => {
  it('AUTH-02 responde signup_failed sem dizer que o e-mail existe, e a conta de quem já tinha fica como estava', async () => {
    const owner = await signup(app, { password: 'senha-da-dona-1' })

    const again = await post('/v1/auth/signup', { email: owner.email, password: 'senha-de-outra-pessoa', age13: true })

    expect(again.statusCode).toBe(422)
    const body = ErrorBodySchema.parse(again.json())
    expect(body.error.code).toBe('signup_failed')
    // nada na resposta confirma o e-mail: nem ele, nem "existe", nem "já"
    expect(again.body).not.toContain(owner.email)
    expect(again.body).not.toMatch(/exist|already|taken|registered|in use|duplicate/i)
    expect(again.json()).not.toHaveProperty('token')

    // a senha da dona continua valendo e a da tentativa não entra
    expect((await login(app, owner.email, 'senha-da-dona-1')).statusCode).toBe(200)
    expect((await login(app, owner.email, 'senha-de-outra-pessoa')).statusCode).toBe(401)
  })

  it('AUTH-02 o mesmo e-mail em outra caixa também é recusado', async () => {
    const owner = await signup(app)
    const again = await post('/v1/auth/signup', { email: owner.email.toUpperCase(), password: PASSWORD, age13: true })

    expect(again.statusCode).toBe(422)
    expect(again.json().error.code).toBe('signup_failed')
  })

  it('AUTH-02 o cadastro recusado gasta o mesmo trabalho de um cadastro que deu certo', async () => {
    const owner = await signup(app)
    let created = 0
    let refused = 0
    // uma volta fora da conta: a primeira chamada de cada caminho paga o aquecimento, que não é o
    // trabalho que se compara
    await post('/v1/auth/signup', { email: newEmail(), password: PASSWORD, age13: true })
    await post('/v1/auth/signup', { email: owner.email, password: PASSWORD, age13: true })
    // alternados, para o que mais estiver rodando na máquina pesar igual nos dois
    for (let round = 0; round < 4; round++) {
      created += await cpuOf(() => post('/v1/auth/signup', { email: newEmail(), password: PASSWORD, age13: true }))
      refused += await cpuOf(() => post('/v1/auth/signup', { email: owner.email, password: PASSWORD, age13: true }))
    }

    // sem o hash no caminho recusado, ele custaria uma pequena fração do outro
    expect(refused / created).toBeGreaterThan(0.5)
    expect(refused / created).toBeLessThan(2)
  })
})

describe('entrar', () => {
  it('AUTH-03 e-mail e senha certos abrem uma sessão que vale nas rotas da conta', async () => {
    const account = await signup(app)
    const response = await login(app, account.email, account.password)

    expect(response.statusCode).toBe(200)
    const session = SessionSchema.parse(response.json())
    expect(session.user).toEqual({ id: account.user.id, email: account.email })
    expect(session.token).not.toBe(account.token)
    expect((await me(session.token)).json().user.id).toBe(account.user.id)
  })

  it('AUTH-03 senha errada e e-mail que não existe respondem exatamente igual', async () => {
    const account = await signup(app)

    const wrongPassword = await login(app, account.email, 'senha-errada-1')
    const unknownEmail = await login(app, newEmail(), 'senha-errada-1')

    expect(wrongPassword.statusCode).toBe(401)
    expect(wrongPassword.json().error.code).toBe('invalid_credentials')
    // a resposta não diz qual dos dois está errado
    expect(unknownEmail.statusCode).toBe(wrongPassword.statusCode)
    expect(unknownEmail.json()).toEqual(wrongPassword.json())
    expect(wrongPassword.body).not.toMatch(/password is|e-?mail (not|does)|no such|unknown user|not found/i)
  })

  it('AUTH-03 conta que só entra pelo Google responde igual a senha errada', async () => {
    const email = newEmail()
    await db.query('INSERT INTO users (email, password_hash, created_at) VALUES ($1, NULL, $2)', [
      email,
      clock.now().toISOString(),
    ])
    const response = await login(app, email, PASSWORD)
    const unknown = await login(app, newEmail(), PASSWORD)

    expect(response.statusCode).toBe(401)
    expect(response.json()).toEqual(unknown.json())
  })

  it('AUTH-03 o login de e-mail que não existe gasta o mesmo trabalho do login com senha errada', async () => {
    const account = await signup(app)
    // a primeira chamada de cada caminho paga a compilação do banco em wasm: fica fora da conta
    await login(app, account.email, 'senha-errada-1')
    await login(app, newEmail(), 'senha-errada-1')
    let wrongPassword = 0
    let unknownEmail = 0
    for (let round = 0; round < 4; round++) {
      wrongPassword += await cpuOf(() => login(app, account.email, 'senha-errada-1'))
      unknownEmail += await cpuOf(() => login(app, newEmail(), 'senha-errada-1'))
    }

    // sem conferir senha nenhuma, o e-mail desconhecido custaria uma pequena fração
    expect(unknownEmail / wrongPassword).toBeGreaterThan(0.5)
    expect(unknownEmail / wrongPassword).toBeLessThan(2)
  })

  it.each([
    ['sem senha', { email: 'a@pawnly.test' }],
    ['sem e-mail', { password: PASSWORD }],
    ['campo a mais', { email: 'a@pawnly.test', password: PASSWORD, userId: 'x' }],
  ])('AUTH-03 pedido de login malformado (%s) é validation_error', async (_case, payload) => {
    const response = await post('/v1/auth/login', payload)

    expect(response.statusCode).toBe(400)
    expect(response.json().error.code).toBe('validation_error')
  })
})

describe('bloqueio depois de muitas falhas', () => {
  const IP = '203.0.113.10'

  async function failTimes(email: string, count: number, ip = IP): Promise<number[]> {
    const statuses: number[] = []
    for (let i = 0; i < count; i++) statuses.push((await login(app, email, 'senha-errada-1', ip)).statusCode)
    return statuses
  }

  it('AUTH-07 dez falhas em 15 minutos ainda deixam a pessoa entrar com a senha certa', async () => {
    const account = await signup(app)

    expect(await failTimes(account.email, 10)).toEqual(Array(10).fill(401))
    expect((await login(app, account.email, account.password, IP)).statusCode).toBe(200)
  })

  it('AUTH-07 tentativas ao mesmo tempo não furam o bloqueio: só onze senhas são conferidas', async () => {
    const account = await signup(app)

    const wrong = Array.from({ length: 18 }, () => login(app, account.email, 'senha-errada-1'))
    const responses = await Promise.all([...wrong, login(app, account.email, account.password)])

    const statuses = responses.map((response) => response.statusCode)
    expect(statuses.filter((status) => status === 401)).toHaveLength(11)
    expect(statuses.filter((status) => status === 429)).toHaveLength(8)
    expect(statuses.at(-1)).toBe(429)
  })

  it('AUTH-07 depois da 11ª falha em 15 minutos, nem a senha certa entra: 429 com o tempo que falta', async () => {
    const account = await signup(app)

    expect(await failTimes(account.email, 11)).toEqual(Array(11).fill(401))
    const blocked = await login(app, account.email, account.password, IP)

    expect(blocked.statusCode).toBe(429)
    const body = ErrorBodySchema.parse(blocked.json())
    expect(body.error.code).toBe('too_many_attempts')
    expect(body.error.details).toEqual({ retryAfterSec: 900 })
    expect(blocked.json()).not.toHaveProperty('token')
  })

  it('AUTH-07 o bloqueio dura 15 minutos: aos 14:59 ainda vale, aos 15:00 a senha certa entra', async () => {
    const account = await signup(app)
    await failTimes(account.email, 11)

    clock.advance(15 * MINUTE - 1000)
    const almost = await login(app, account.email, account.password, IP)
    expect(almost.statusCode).toBe(429)
    expect(almost.json().error.details).toEqual({ retryAfterSec: 1 })

    clock.advance(1000)
    expect((await login(app, account.email, account.password, IP)).statusCode).toBe(200)
  })

  it('AUTH-07 tentar durante o bloqueio não o estende', async () => {
    const account = await signup(app)
    await failTimes(account.email, 11)

    clock.advance(10 * MINUTE)
    expect(await failTimes(account.email, 3)).toEqual([429, 429, 429])

    clock.advance(5 * MINUTE)
    expect((await login(app, account.email, account.password, IP)).statusCode).toBe(200)
  })

  it('AUTH-07 o bloqueio vale para aquela conta e aquele IP: outro IP e outra conta seguem entrando', async () => {
    const account = await signup(app)
    const neighbour = await signup(app)
    await failTimes(account.email, 11)

    expect((await login(app, account.email, account.password, IP)).statusCode).toBe(429)
    expect((await login(app, account.email, account.password, '203.0.113.99')).statusCode).toBe(200)
    expect((await login(app, neighbour.email, neighbour.password, IP)).statusCode).toBe(200)
  })

  it('AUTH-07 falhas espalhadas por mais de 15 minutos não bloqueiam', async () => {
    const account = await signup(app)
    await failTimes(account.email, 10)

    clock.advance(15 * MINUTE + 1000)
    expect(await failTimes(account.email, 1)).toEqual([401])
    expect((await login(app, account.email, account.password, IP)).statusCode).toBe(200)
  })

  it('AUTH-07 entrar com a senha certa zera as falhas', async () => {
    const account = await signup(app)
    await failTimes(account.email, 10)
    expect((await login(app, account.email, account.password, IP)).statusCode).toBe(200)

    // mais dez falhas depois do login certo: se as primeiras ainda contassem, já estaria bloqueada
    expect(await failTimes(account.email, 10)).toEqual(Array(10).fill(401))
    expect((await login(app, account.email, account.password, IP)).statusCode).toBe(200)
  })

  it('AUTH-07 e-mail sem conta é bloqueado do mesmo jeito, sem revelar que não existe', async () => {
    const ghost = newEmail()

    expect(await failTimes(ghost, 11)).toEqual(Array(11).fill(401))
    const blocked = await login(app, ghost, PASSWORD, IP)

    expect(blocked.statusCode).toBe(429)
    expect(blocked.json().error.code).toBe('too_many_attempts')
  })

  it('AUTH-07 o que fica guardado do bloqueio é um hash: nem o e-mail nem o IP', async () => {
    const account = await signup(app)
    const ip = '198.51.100.77'
    await failTimes(account.email, 2, ip)

    const { rows } = await db.query<{ key_hash: string }>('SELECT key_hash FROM login_throttle')
    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows) {
      expect(row.key_hash).toMatch(/^[0-9a-f]{64}$/)
      expect(row.key_hash).not.toContain(account.email)
      expect(row.key_hash).not.toContain(ip)
    }
  })

  it('AUTH-07 linha de bloqueio parada há mais de 24 horas é apagada na manutenção', async () => {
    await db.query('DELETE FROM login_throttle')
    const account = await signup(app)
    await failTimes(account.email, 3)

    clock.advance(23 * 60 * MINUTE)
    await app.runMaintenance()
    expect((await db.query('SELECT 1 FROM login_throttle')).rows).toHaveLength(1)

    clock.advance(61 * MINUTE)
    await app.runMaintenance()
    expect((await db.query('SELECT 1 FROM login_throttle')).rows).toHaveLength(0)
  })
})

describe('sair', () => {
  it('API-03 sair encerra a sessão do token: ele passa a responder 401, e as outras sessões da conta seguem', async () => {
    const account = await signup(app)
    const second = SessionSchema.parse((await login(app, account.email, account.password)).json())

    const out = await app.inject({ method: 'POST', url: '/v1/auth/logout', headers: bearer(account.token) })

    expect(out.statusCode).toBe(204)
    expect(out.body).toBe('')
    expect((await me(account.token)).statusCode).toBe(401)
    expect((await me(second.token)).statusCode).toBe(200)
  })

  it('API-03 sair sem token responde 401 invalid_token', async () => {
    const out = await app.inject({ method: 'POST', url: '/v1/auth/logout' })

    expect(out.statusCode).toBe(401)
    expect(ErrorBodySchema.parse(out.json()).error.code).toBe('invalid_token')
  })
})

describe('formas de entrar', () => {
  it('AUTH-01 sem credencial do Google a api diz que o Google está desligado', async () => {
    const response = await app.inject({ method: 'GET', url: '/v1/auth/providers' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ google: false })
  })

  it('AUTH-01 com o provedor configurado a api diz que o Google está ligado', async () => {
    const withGoogle = await startTestApp({ db, config: OPEN_LIMITS, oidc: fakeOidc().provider })
    const response = await withGoogle.inject({ method: 'GET', url: '/v1/auth/providers' })

    expect(response.json()).toEqual({ google: true })
    await withGoogle.close()
  })
})
