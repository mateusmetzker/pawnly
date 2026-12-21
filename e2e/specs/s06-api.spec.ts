import { randomUUID } from 'node:crypto'
import type { APIRequestContext } from '@playwright/test'
import { novaConta, novoEmail, SENHA_E2E, type Sessao } from '../support/conta'
import { licoesNaOrdem } from '../support/conteudo'
import { expect, test } from '../support/fixtures'

// S6 pela api, contra o Postgres 17 da stack: o mesmo SQL que os testes de api rodam em PGlite.
// Cada teste cria a própria conta. Os lances e as lições vêm do conteúdo do checkout.
const licoes = licoesNaOrdem()
const primeira = licoes[0]?.id ?? ''
const segunda = licoes[1]?.id ?? ''

function bearer(token: string): { authorization: string } {
  return { authorization: `Bearer ${token}` }
}

const TZ = 'America/Sao_Paulo'

/** O dia do calendário de quem está em São Paulo, como o aparelho gravaria. */
function diaLocal(quando: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    quando,
  )
}

function licaoConcluida(lessonId: string, quando = new Date()) {
  return {
    id: randomUUID(),
    kind: 'lesson.completed',
    payload: { lessonId },
    occurredAt: quando.toISOString(),
    localDate: diaLocal(quando),
    tz: TZ,
  }
}

async function sync(request: APIRequestContext, token: string, events: unknown[]) {
  return request.post('/v1/sync', { headers: bearer(token), data: { tz: TZ, events } })
}

async function entrar(request: APIRequestContext, email: string, senha: string) {
  return request.post('/v1/auth/login', { data: { email, password: senha } })
}

test.describe('S6: contas pela api, no Postgres', () => {
  test('AUTH-01 criar conta devolve a sessão e ela vale em /v1/me', async ({ request }) => {
    const email = novoEmail()
    const criada = await request.post('/v1/auth/signup', { data: { email, password: SENHA_E2E, age13: true } })

    expect(criada.status()).toBe(201)
    const sessao = (await criada.json()) as Sessao
    expect(sessao.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(sessao.user.email).toBe(email)

    const eu = await request.get('/v1/me', { headers: bearer(sessao.token) })
    expect(eu.status()).toBe(200)
    expect((await eu.json()).user).toMatchObject({ id: sessao.user.id, email, hasPassword: true, google: false })
  })

  test('AUTH-02 e-mail já cadastrado responde signup_failed, sem confirmar que existe', async ({ request }) => {
    const conta = await novaConta(request)
    const repetida = await request.post('/v1/auth/signup', {
      data: { email: conta.email, password: 'outra-senha-2026', age13: true },
    })

    expect(repetida.status()).toBe(422)
    expect((await repetida.json()).error.code).toBe('signup_failed')
    expect(await repetida.text()).not.toContain(conta.email)
    expect((await entrar(request, conta.email, 'outra-senha-2026')).status()).toBe(401)
    expect((await entrar(request, conta.email, conta.senha)).status()).toBe(200)
  })

  test('AUTH-03 senha errada e e-mail que não existe respondem igual', async ({ request }) => {
    const conta = await novaConta(request)

    const senhaErrada = await entrar(request, conta.email, 'senha-errada-1')
    const semConta = await entrar(request, novoEmail(), 'senha-errada-1')

    expect(senhaErrada.status()).toBe(401)
    expect(semConta.status()).toBe(401)
    expect(await semConta.json()).toEqual(await senhaErrada.json())
    expect((await senhaErrada.json()).error.code).toBe('invalid_credentials')
  })

  test('API-03 token inválido responde 401 com código em JSON em toda rota protegida', async ({ request }) => {
    const rotas: { metodo: 'get' | 'post' | 'put' | 'delete'; url: string; data?: unknown }[] = [
      { metodo: 'get', url: '/v1/me' },
      { metodo: 'post', url: '/v1/sync', data: { tz: 'UTC', events: [] } },
      { metodo: 'get', url: '/v1/me/game' },
      { metodo: 'post', url: '/v1/auth/logout' },
      { metodo: 'delete', url: '/v1/me', data: { confirm: true } },
    ]
    for (const rota of rotas) {
      for (const headers of [{}, bearer('token-que-nao-existe'), { authorization: 'Bearer' }]) {
        const resposta = await request[rota.metodo](rota.url, { headers, ...(rota.data ? { data: rota.data } : {}) })
        expect(resposta.status(), `${rota.metodo} ${rota.url}`).toBe(401)
        expect(resposta.headers()['content-type']).toContain('application/json')
        expect((await resposta.json()).error.code).toBe('invalid_token')
      }
    }
  })

  test('API-03 depois de sair, o token deixa de valer', async ({ request }) => {
    const conta = await novaConta(request)
    expect((await request.post('/v1/auth/logout', { headers: bearer(conta.token) })).status()).toBe(204)

    const eu = await request.get('/v1/me', { headers: bearer(conta.token) })
    expect(eu.status()).toBe(401)
    expect((await eu.json()).error.code).toBe('invalid_token')
  })

  test('AUTH-07 depois de 11 senhas erradas a conta fica bloqueada para aquele IP, mesmo com a senha certa', async ({
    request,
  }) => {
    const conta = await novaConta(request)
    for (let tentativa = 1; tentativa <= 11; tentativa++) {
      expect((await entrar(request, conta.email, 'senha-errada-1')).status(), `tentativa ${tentativa}`).toBe(401)
    }

    const bloqueada = await entrar(request, conta.email, conta.senha)

    expect(bloqueada.status()).toBe(429)
    const corpo = await bloqueada.json()
    expect(corpo.error.code).toBe('too_many_attempts')
    expect(corpo.error.details.retryAfterSec).toBeGreaterThan(14 * 60)
    expect(corpo.error.details.retryAfterSec).toBeLessThanOrEqual(15 * 60)
    // outra conta, do mesmo IP, entra normalmente
    const vizinha = await novaConta(request)
    expect((await entrar(request, vizinha.email, vizinha.senha)).status()).toBe(200)
  })

  test('AUTH-07 onze falhas ao mesmo tempo contam as onze: a conta sai bloqueada', async ({ request }) => {
    const conta = await novaConta(request)
    const respostas = await Promise.all(
      Array.from({ length: 11 }, () => entrar(request, conta.email, 'senha-errada-1')),
    )
    for (const resposta of respostas) expect([401, 429]).toContain(resposta.status())

    expect((await entrar(request, conta.email, conta.senha)).status()).toBe(429)
  })

  test('AUTH-07 trinta tentativas ao mesmo tempo não furam o bloqueio: só onze senhas são conferidas', async ({
    request,
  }) => {
    const conta = await novaConta(request)
    const respostas = await Promise.all(
      Array.from({ length: 30 }, () => entrar(request, conta.email, 'senha-errada-1')),
    )
    const status = respostas.map((resposta) => resposta.status())

    expect(status.filter((codigo) => codigo === 401)).toHaveLength(11)
    expect(status.filter((codigo) => codigo === 429)).toHaveLength(19)
  })

  test('AUTH-06 excluir a conta apaga tudo na hora: o token cai e a senha não entra mais', async ({ request }) => {
    const conta = await novaConta(request)
    expect((await sync(request, conta.token, [licaoConcluida(primeira)])).status()).toBe(200)

    const semConfirmar = await request.delete('/v1/me', { headers: bearer(conta.token), data: {} })
    expect(semConfirmar.status()).toBe(400)
    const excluida = await request.delete('/v1/me', { headers: bearer(conta.token), data: { confirm: true } })
    expect(excluida.status()).toBe(204)

    expect((await request.get('/v1/me', { headers: bearer(conta.token) })).status()).toBe(401)
    expect((await entrar(request, conta.email, conta.senha)).status()).toBe(401)
    // o mesmo e-mail volta a poder criar conta, sem o progresso antigo
    const nova = await novaConta(request, { email: conta.email })
    const progresso = await (await sync(request, nova.token, [])).json()
    expect(progresso.state.events).toBe(0)
  })
})

test.describe('S6: sync pela api, no Postgres', () => {
  test('PRG-06 o mesmo evento enviado duas vezes conta uma vez só', async ({ request }) => {
    const conta = await novaConta(request)
    const evento = licaoConcluida(primeira)

    const primeiraVez = await (await sync(request, conta.token, [evento])).json()
    const segundaVez = await (await sync(request, conta.token, [evento])).json()

    expect(primeiraVez.accepted).toEqual([evento.id])
    expect(segundaVez.accepted).toEqual([evento.id])
    expect(segundaVez.state.events).toBe(1)
    expect(segundaVez.state).toEqual(primeiraVez.state)
    expect(segundaVez.snapshot.lessons.done).toBe(1)
    expect(segundaVez.snapshot.streak.current).toBe(1)
  })

  test('PRG-06 cinco envios do mesmo lote ao mesmo tempo gravam cada evento uma vez', async ({ request }) => {
    const conta = await novaConta(request)
    const lote = [licaoConcluida(primeira), licaoConcluida(segunda)]

    const respostas = await Promise.all(Array.from({ length: 5 }, () => sync(request, conta.token, lote)))

    for (const resposta of respostas) expect(resposta.status()).toBe(200)
    const depois = await (await sync(request, conta.token, [])).json()
    expect(depois.state.events).toBe(2)
    expect(depois.snapshot.lessons.done).toBe(2)
  })

  test('PRG-06 evento inválido volta em rejected e o válido do mesmo lote entra', async ({ request }) => {
    const conta = await novaConta(request)
    const bom = licaoConcluida(primeira)
    const ruim = { ...licaoConcluida(segunda), localDate: '2020-01-01' }

    const resultado = await (await sync(request, conta.token, [ruim, bom])).json()

    expect(resultado.accepted).toEqual([bom.id])
    expect(resultado.rejected).toEqual([{ id: ruim.id, code: 'invalid_event' }])
    expect(resultado.state.events).toBe(1)
  })

  test('PRG-05 duas sessões da mesma conta recebem o mesmo progresso e a mesma sequência', async ({ request }) => {
    const conta = await novaConta(request)
    const ontem = new Date(Date.now() - 86_400_000)
    const doPrimeiro = await (
      await sync(request, conta.token, [licaoConcluida(primeira, ontem), licaoConcluida(segunda)])
    ).json()

    const outra = (await (await entrar(request, conta.email, conta.senha)).json()) as Sessao
    const doSegundo = await (await sync(request, outra.token, [])).json()

    expect(doSegundo.state).toEqual(doPrimeiro.state)
    expect(doSegundo.snapshot).toEqual(doPrimeiro.snapshot)
    expect(doSegundo.snapshot.streak).toEqual({ current: 2, best: 2, activeToday: true })
    expect(doSegundo.snapshot.lessons.done).toBe(2)
  })

  test('AUTH-05 o progresso e a partida de uma conta não aparecem para outra', async ({ request }) => {
    const a = await novaConta(request)
    const b = await novaConta(request)
    await sync(request, a.token, [licaoConcluida(primeira)])
    const partida = {
      gameId: randomUUID(),
      status: 'in_progress',
      level: 2,
      humanColor: 'white',
      allowTakeback: true,
      moves: ['e2e4', 'e7e5'],
      updatedAt: new Date().toISOString(),
    }
    expect((await request.put('/v1/me/game', { headers: bearer(a.token), data: partida })).status()).toBe(200)

    const progressoDeB = await (await sync(request, b.token, [])).json()
    const partidaDeB = await (await request.get('/v1/me/game', { headers: bearer(b.token) })).json()

    expect(progressoDeB.state.events).toBe(0)
    expect(progressoDeB.state.lessons).toEqual({})
    expect(partidaDeB).toEqual({ game: null })
    expect(await (await request.get('/v1/me/game', { headers: bearer(a.token) })).json()).toEqual({ game: partida })
  })

  test('PRG-05 partida guardada: a cópia mais nova vence e a antiga recebe a que ficou', async ({ request }) => {
    const conta = await novaConta(request)
    const base = {
      gameId: randomUUID(),
      status: 'in_progress',
      level: 1,
      humanColor: 'black',
      allowTakeback: false,
      moves: ['e2e4'],
      updatedAt: '2026-12-20T15:00:00.000Z',
    }
    const nova = { ...base, moves: ['e2e4', 'c7c5'], updatedAt: '2026-12-20T15:00:05.000Z' }

    expect(await (await request.put('/v1/me/game', { headers: bearer(conta.token), data: base })).json()).toEqual({
      game: base,
      applied: true,
    })
    expect(await (await request.put('/v1/me/game', { headers: bearer(conta.token), data: nova })).json()).toEqual({
      game: nova,
      applied: true,
    })
    expect(await (await request.put('/v1/me/game', { headers: bearer(conta.token), data: base })).json()).toEqual({
      game: nova,
      applied: false,
    })
  })
})

test.describe('S6: Google pela api, com o provedor OIDC falso', () => {
  /** Faz o caminho inteiro do Google sem tela: início, login no provedor falso, volta e troca do código. */
  async function entrarComGoogle(request: APIRequestContext, email: string, verificado = true, age13 = '1') {
    const inicio = await request.get(`/v1/auth/google/start?age13=${age13}`, { maxRedirects: 0 })
    expect(inicio.status()).toBe(302)
    const provedor = inicio.headers().location ?? ''
    expect(provedor).toContain('http://mock-oidc:8080/default/authorize')
    expect(provedor).toContain('code_challenge_method=S256')

    // a tela de login do provedor falso: o usuário vira o `sub` e as claims entram no ID token
    const login = await request.post(provedor, {
      form: { username: `google-${email}`, claims: JSON.stringify({ email, email_verified: verificado }) },
      maxRedirects: 0,
    })
    expect(login.status()).toBe(302)
    const volta = await request.get(login.headers().location ?? '', { maxRedirects: 0 })
    expect(volta.status()).toBe(302)
    return new URL(volta.headers().location ?? '', 'http://localhost')
  }

  test('AUTH-01 a api diz que o Google está ligado quando há credencial', async ({ request }) => {
    expect(await (await request.get('/v1/auth/providers')).json()).toEqual({ google: true })
  })

  test('AUTH-01 quem entra pelo Google com e-mail verificado ganha conta e sessão, e o código vale uma vez', async ({
    request,
  }) => {
    const email = novoEmail()
    const retorno = await entrarComGoogle(request, email)
    expect(retorno.pathname).toBe('/app/conta/retorno')
    const code = retorno.searchParams.get('code') ?? ''

    const fim = await request.post('/v1/auth/google/finish', { data: { code } })
    expect(fim.status()).toBe(200)
    const sessao = await fim.json()
    expect(sessao.created).toBe(true)
    expect(sessao.user.email).toBe(email)
    const eu = await (await request.get('/v1/me', { headers: bearer(sessao.token) })).json()
    expect(eu.user).toMatchObject({ email, hasPassword: false, google: true })

    const deNovo = await request.post('/v1/auth/google/finish', { data: { code } })
    expect(deNovo.status()).toBe(401)
    expect((await deNovo.json()).error.code).toBe('invalid_code')

    // a segunda entrada da mesma pessoa cai na mesma conta
    const outraVez = await entrarComGoogle(request, email, true, '0')
    const segunda = await (
      await request.post('/v1/auth/google/finish', { data: { code: outraVez.searchParams.get('code') } })
    ).json()
    expect(segunda.created).toBe(false)
    expect(segunda.user.id).toBe(sessao.user.id)
  })

  test('AUTH-01 e-mail não verificado e conta inexistente sem os 13 anos voltam para entrar, sem sessão', async ({
    request,
  }) => {
    const naoVerificado = await entrarComGoogle(request, novoEmail(), false)
    expect(naoVerificado.pathname).toBe('/app/entrar')
    expect(naoVerificado.searchParams.get('erro')).toBe('email_nao_verificado')

    const semConta = await entrarComGoogle(request, novoEmail(), true, '0')
    expect(semConta.pathname).toBe('/app/entrar')
    expect(semConta.searchParams.get('erro')).toBe('sem_conta')
  })

  test('AUTH-01 o Google com o e-mail de uma conta de senha assume a conta e o progresso fica', async ({ request }) => {
    const conta = await novaConta(request)
    await sync(request, conta.token, [licaoConcluida(primeira)])

    const retorno = await entrarComGoogle(request, conta.email)
    const sessao = await (
      await request.post('/v1/auth/google/finish', { data: { code: retorno.searchParams.get('code') } })
    ).json()

    expect(sessao.created).toBe(false)
    expect(sessao.user.id).toBe(conta.user.id)
    expect((await request.get('/v1/me', { headers: bearer(conta.token) })).status()).toBe(401)
    expect((await entrar(request, conta.email, conta.senha)).status()).toBe(401)
    const progresso = await (await sync(request, sessao.token, [])).json()
    expect(progresso.snapshot.lessons.done).toBe(1)
  })
})
