import { randomUUID } from 'node:crypto'
import type { APIRequestContext, BrowserContext, Page, TestInfo } from '@playwright/test'
import { novaConta, novoEmail, SENHA_E2E, type Sessao } from '../support/conta'
import { type Licao, licoesNaOrdem } from '../support/conteudo'
import { expect, test } from '../support/fixtures'
import { jogar } from '../support/tabuleiro'

// S6 pelas telas, contra a stack inteira (Postgres 17 e provedor OIDC falso). Cada teste cria a
// própria conta; um "outro aparelho" é outro contexto de navegador.
const licoes = licoesNaOrdem()
const primeira = licoes[0] as Licao
const segunda = licoes[1] as Licao
const total = licoes.length
const TZ = 'America/Sao_Paulo'

async function concluirNaTela(page: Page, licao: Licao): Promise<void> {
  for (let indice = 0; indice < licao.steps.length; indice++) {
    await expect(page.getByTestId('lesson-step')).toHaveText(`Passo ${indice + 1} de ${licao.steps.length}`)
    await jogar(page, licao.steps[indice]?.expected[0] as string)
  }
  await expect(page.getByRole('heading', { name: 'Lição concluída' })).toBeVisible()
}

async function fazerLicao(page: Page, licao: Licao): Promise<void> {
  await page.goto(`/app/licao/${licao.id}`)
  await concluirNaTela(page, licao)
}

async function preencher(page: Page, email: string, senha: string): Promise<void> {
  await page.getByLabel('E-mail', { exact: true }).fill(email)
  await page.getByLabel('Senha', { exact: true }).fill(senha)
}

async function criarContaNaTela(page: Page, email: string): Promise<void> {
  await page.goto('/app/criar-conta')
  await preencher(page, email, SENHA_E2E)
  await page.getByRole('switch', { name: /Tenho 13 anos ou mais/ }).click()
  await page.getByRole('button', { name: 'Criar conta', exact: true }).click()
  await expect(page).toHaveURL(/\/app$/)
}

async function entrarNaTela(page: Page, email: string, senha = SENHA_E2E): Promise<void> {
  await page.goto('/app/entrar')
  await preencher(page, email, senha)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
}

/** O progresso que o servidor tem da conta, lido por uma sessão à parte. */
async function noServidor(request: APIRequestContext, email: string) {
  const sessao = (await (
    await request.post('/v1/auth/login', { data: { email, password: SENHA_E2E } })
  ).json()) as Sessao
  const resposta = await request.post('/v1/sync', {
    headers: { authorization: `Bearer ${sessao.token}` },
    data: { tz: TZ, events: [] },
  })
  return (await resposta.json()) as {
    state: { events: number; activeDates: string[] }
    snapshot: { streak: { current: number }; lessons: { done: number } }
  }
}

async function progresso(page: Page, concluidas: number): Promise<void> {
  await page.goto('/app/progresso')
  await expect(page.getByTestId('progress-lessons')).toHaveText(`${concluidas} de ${total}`)
  await expect(page.getByTestId('progress-streak')).toHaveText('1')
}

async function foto(page: Page, info: TestInfo, nome: string): Promise<void> {
  await page.screenshot({ path: `test-results/telas-s06/${info.project.name}-${nome}.png`, fullPage: true })
}

/** Outro aparelho: um contexto novo, com a mesma tela, o mesmo toque e o mesmo tema do projeto. */
async function outroAparelho(
  info: TestInfo,
  criar: (opcoes: object) => Promise<BrowserContext>,
): Promise<BrowserContext> {
  const { viewport, hasTouch, isMobile, colorScheme, locale, timezoneId, baseURL, userAgent } = info.project.use
  return criar({ viewport, hasTouch, isMobile, colorScheme, locale, timezoneId, baseURL, userAgent })
}

test.describe('S6: conta, progresso e sync pelas telas', () => {
  test('PRG-05 o convidado cria a conta e o mesmo progresso aparece e anda nos dois aparelhos', async ({
    page,
    browser,
    request,
    diario,
  }, info) => {
    const email = novoEmail()
    await fazerLicao(page, primeira)
    await criarContaNaTela(page, email)
    await progresso(page, 1)
    await expect(page.getByText('Em dia')).toBeVisible()

    const outro = await outroAparelho(info, (opcoes) => browser.newContext(opcoes))
    try {
      const segundaTela = await outro.newPage()
      await entrarNaTela(segundaTela, email)
      await expect(segundaTela).toHaveURL(/\/app$/)
      await progresso(segundaTela, 1)

      await fazerLicao(segundaTela, segunda)
      await expect.poll(async () => (await noServidor(request, email)).snapshot.lessons.done).toBe(2)

      await progresso(page, 2)
      await foto(page, info, 'progresso')
      await page.goto('/app/conta')
      await expect(page.getByText('Entra com e-mail e senha')).toBeVisible()
      await foto(page, info, 'conta')
    } finally {
      await outro.close()
    }

    const servidor = await noServidor(request, email)
    expect(servidor.state.events).toBe(primeira.steps.length + segunda.steps.length + 2)
    expect(diario.errosDePagina).toEqual([])
    expect(diario.violacoesCsp).toEqual([])
  })

  test('PRG-06 a lição feita sem rede fica no aparelho e chega uma vez só quando a rede volta', async ({
    page,
    context,
    request,
  }, info) => {
    const email = novoEmail()
    await criarContaNaTela(page, email)
    await page.goto(`/app/licao/${primeira.id}`)
    await expect(page.getByRole('grid')).toBeVisible()

    await context.setOffline(true)
    await concluirNaTela(page, primeira)
    await page.getByRole('link', { name: 'Voltar à trilha' }).click()
    await page.getByRole('link', { name: 'Progresso', exact: true }).click()
    await expect(page.getByTestId('progress-lessons')).toHaveText(`1 de ${total}`)
    await expect(page.getByText('Pendente')).toBeVisible()
    await foto(page, info, 'progresso-pendente')

    await context.setOffline(false)
    await expect(page.getByText('Em dia')).toBeVisible({ timeout: 90_000 })
    await page.reload()
    await expect(page.getByText('Em dia')).toBeVisible()
    await expect(page.getByTestId('progress-lessons')).toHaveText(`1 de ${total}`)

    const servidor = await noServidor(request, email)
    expect(servidor.state.events).toBe(primeira.steps.length + 1)
    expect(servidor.snapshot.lessons.done).toBe(1)
    expect(servidor.snapshot.streak.current).toBe(1)
  })

  test('AUTH-04 ao entrar numa conta que já existe, a pessoa escolhe juntar o progresso de convidado', async ({
    page,
    request,
  }) => {
    const conta = await novaConta(request)
    await fazerLicao(page, primeira)

    await entrarNaTela(page, conta.email)
    await expect(page.getByRole('heading', { name: 'Juntar o progresso de convidado?' })).toBeVisible()
    await page.getByRole('button', { name: 'Juntar à minha conta' }).click()

    await expect(page).toHaveURL(/\/app$/)
    await expect.poll(async () => (await noServidor(request, conta.email)).snapshot.lessons.done).toBe(1)
    await progresso(page, 1)
  })

  test('AUTH-02 cadastro repetido e senha errada não dizem se o e-mail tem conta', async ({ page, request }, info) => {
    const conta = await novaConta(request)
    await page.goto('/app/criar-conta')
    await preencher(page, conta.email, 'outra-senha-2026')
    await page.getByRole('switch', { name: /Tenho 13 anos ou mais/ }).click()
    await foto(page, info, 'criar-conta')
    await page.getByRole('button', { name: 'Criar conta', exact: true }).click()
    await expect(page.getByRole('alert')).toHaveText('Não foi possível criar a conta com esses dados')

    for (const email of [conta.email, novoEmail()]) {
      await entrarNaTela(page, email, 'senha-errada-1')
      await expect(page.getByRole('alert')).toHaveText('E-mail ou senha incorretos')
    }
    await foto(page, info, 'entrar')
  })

  test('AUTH-06 excluir a conta pede confirmação e depois a senha não entra mais', async ({ page }) => {
    const email = novoEmail()
    await criarContaNaTela(page, email)
    await page.goto('/app/conta')

    await page.getByRole('button', { name: 'Excluir a conta', exact: true }).click()
    await page.getByRole('button', { name: 'Excluir a conta e o progresso' }).click()
    await expect(page.getByText('A conta e todo o progresso dela foram excluídos.')).toBeVisible()

    await entrarNaTela(page, email)
    await expect(page.getByRole('alert')).toHaveText('E-mail ou senha incorretos')
  })

  test('AUTH-01 pela tela, o Google cria a conta no provedor falso e volta já dentro', async ({ page, diario }) => {
    const email = novoEmail()
    await page.goto('/app/criar-conta')
    await page.getByRole('switch', { name: /Tenho 13 anos ou mais/ }).click()
    await page.getByRole('link', { name: 'Criar conta com Google' }).click()

    await expect(page).toHaveURL(/mock-oidc:8080/)
    await page.locator('input[name="username"]').fill(`google-${randomUUID()}`)
    await page.locator('textarea[name="claims"]').fill(JSON.stringify({ email, email_verified: true }))
    await page.locator('[type="submit"]').click()

    await expect(page).toHaveURL(/localhost\/app$/)
    await page.goto('/app/conta')
    await expect(page.getByText('Entra com Google', { exact: true })).toBeVisible()
    await expect(page.getByText(email).first()).toBeVisible()

    // A tela de login do provedor falso puxa fontes do Google por conta própria; não é pedido do app.
    // Se o app tentasse o mesmo, a CSP barraria e a violação apareceria abaixo.
    const doProvedor = /^http:\/\/fonts\.(googleapis|gstatic)\.com\//
    diario.pedidosExternos = diario.pedidosExternos.filter((url) => !doProvedor.test(url))
    expect(diario.violacoesCsp).toEqual([])
  })

  test('MAS-07 com a sequência de ontem e nada hoje, o Pip convida sem cobrar', async ({ page, request }, info) => {
    const conta = await novaConta(request)
    const ontem = new Date(Date.now() - 86_400_000)
    const localDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(ontem)
    await request.post('/v1/sync', {
      headers: { authorization: `Bearer ${conta.token}` },
      data: {
        tz: TZ,
        events: [
          {
            id: randomUUID(),
            kind: 'lesson.completed',
            payload: { lessonId: primeira.id },
            occurredAt: ontem.toISOString(),
            localDate,
            tz: TZ,
          },
        ],
      },
    })

    await entrarNaTela(page, conta.email)
    await expect(page).toHaveURL(/\/app$/)
    await page.goto('/app/progresso')

    await expect(page.getByText('Hoje ainda não teve lance. Uma lição curtinha e a sequência segue.')).toBeVisible()
    await expect(page.getByTestId('progress-streak')).toHaveText('1')
    await foto(page, info, 'progresso-sono')
  })

  test('MAS-08 quem ainda não fez nada vê o Pip, o porquê e um botão', async ({ page }, info) => {
    await page.goto('/app/progresso')
    await expect(page.getByText('Ainda não tem nada por aqui, e o primeiro lance é sempre o mais fácil.')).toBeVisible()
    await foto(page, info, 'progresso-vazio')
    await page.getByRole('link', { name: 'Fazer a primeira lição' }).click()
    await expect(page).toHaveURL(new RegExp(`/app/licao/${primeira.id}$`))
  })
})
