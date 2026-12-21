import type { Page } from '@playwright/test'
import { type Licao, licoesNaOrdem } from '../support/conteudo'
import { expect, test } from '../support/fixtures'
import { digitarLance, jogar, jogarOutroLance, jogarPeloTeclado, pecaEm } from '../support/tabuleiro'
import { medirAte, tempoMedido } from '../support/tempo'

// S1: um convidado abre o app, conclui a primeira lição e vê a segunda desbloqueada.
// Os lances vêm do conteúdo do checkout: a spec vale para qualquer trilha.
const licoes = licoesNaOrdem()
const primeira = licoes[0] as Licao
const segunda = licoes[1] as Licao

function passo(licao: Licao, indice: number) {
  const item = licao.steps[indice]
  if (!item) throw new Error(`a lição ${licao.id} não tem o passo ${indice + 1}`)
  return item
}

function esperado(licao: Licao, indice: number): string {
  return passo(licao, indice).expected[0] as string
}

function contador(licao: Licao, indice: number): string {
  return `Passo ${indice + 1} de ${licao.steps.length}`
}

async function abrirLicao(page: Page, licao: Licao): Promise<void> {
  await page.goto(`/app/licao/${licao.id}`)
  await expect(page.getByRole('grid')).toBeVisible()
  await expect(page.getByTestId('lesson-step')).toHaveText(contador(licao, 0))
}

async function concluir(page: Page, licao: Licao): Promise<void> {
  for (let indice = 0; indice < licao.steps.length; indice++) {
    await expect(page.getByTestId('lesson-step')).toHaveText(contador(licao, indice))
    await jogar(page, esperado(licao, indice))
  }
  await expect(page.getByRole('heading', { name: 'Lição concluída' })).toBeVisible()
}

test.describe('S1: a primeira lição, de ponta a ponta', () => {
  test.beforeAll(() => {
    expect(licoes.length, 'a trilha precisa de pelo menos duas lições').toBeGreaterThanOrEqual(2)
  })

  test('LES-05 o convidado conclui a primeira lição e vê a segunda desbloqueada', async ({ page, diario }) => {
    // desde o S8 a raiz é a apresentação; o convidado entra por ela
    await page.goto('/')
    await page.getByRole('link', { name: 'Começar sem conta' }).click()
    await expect(page).toHaveURL(/\/app$/)
    await page.getByRole('link', { name: 'Trilha', exact: true }).click()
    await expect(page).toHaveURL(/\/app\/trilha$/)

    // antes: a primeira disponível, a segunda bloqueada dizendo o que falta
    const linhaDaPrimeira = page.getByRole('link', { name: new RegExp(primeira.title) })
    await expect(linhaDaPrimeira).toContainText('disponível')
    const linhaDaSegunda = page.locator('.les', { hasText: segunda.title })
    await expect(linhaDaSegunda).toContainText(`Conclua "${primeira.title}" antes`)
    await expect(page.getByRole('link', { name: new RegExp(segunda.title) })).toHaveCount(0)

    await linhaDaPrimeira.click()
    await expect(page).toHaveURL(new RegExp(`/app/licao/${primeira.id}$`))
    await concluir(page, primeira)

    // a conclusão conta o dia e oferece a lição que foi liberada
    await expect(page.getByTestId('lesson-streak')).toHaveText('1 dia seguido')
    await expect(page.getByRole('link', { name: `Próxima lição: ${segunda.title}` })).toBeVisible()

    await page.getByRole('link', { name: 'Voltar à trilha' }).click()
    await expect(page.getByRole('link', { name: new RegExp(primeira.title) })).toContainText('concluída')
    await expect(page.getByRole('link', { name: new RegExp(segunda.title) })).toContainText('disponível')

    // o progresso está no aparelho: recarregar não muda nada
    await page.reload()
    await expect(page.getByRole('link', { name: new RegExp(primeira.title) })).toContainText('concluída')
    await expect(page.getByRole('link', { name: new RegExp(segunda.title) })).toContainText('disponível')

    // e a segunda lição abre
    await page.getByRole('link', { name: new RegExp(segunda.title) }).click()
    await expect(page.getByTestId('lesson-step')).toHaveText(contador(segunda, 0))
    await expect(page.getByText(passo(segunda, 0).instruction)).toBeVisible()

    expect(diario.errosDePagina).toEqual([])
    expect(diario.errosDeConsole).toEqual([])
    expect(diario.violacoesCsp).toEqual([])
  })

  test('LES-02 a lição aberta mostra o tabuleiro, a instrução do passo e o contador', async ({ page }) => {
    await abrirLicao(page, primeira)
    await expect(page.getByRole('heading', { name: primeira.title })).toBeVisible()
    await expect(page.getByRole('grid', { name: `Lição ${primeira.title}, passo 1` })).toBeVisible()
    await expect(page.getByText(passo(primeira, 0).instruction)).toBeVisible()
    await expect(page.getByTestId('lesson-step')).toHaveText(contador(primeira, 0))
    // a peça do lance esperado está na casa de origem
    expect(await pecaEm(page, esperado(primeira, 0).slice(0, 2))).not.toBeNull()
  })

  test('LES-03 o lance esperado avança para o próximo passo em até 500 ms', async ({ page }) => {
    await abrirLicao(page, primeira)
    await medirAte(page, '[data-testid="lesson-step"]', contador(primeira, 1))
    await jogar(page, esperado(primeira, 0))
    const ms = await tempoMedido(page)
    expect(ms).toBeGreaterThan(0)
    expect(ms).toBeLessThanOrEqual(500)
    await expect(page.getByText(passo(primeira, 1).instruction)).toBeVisible()
  })

  test('LES-04 o lance que não é o esperado devolve a peça, mostra a dica e mantém o passo', async ({ page }) => {
    await abrirLicao(page, primeira)
    const origem = await jogarOutroLance(page, esperado(primeira, 0))

    const dica = passo(primeira, 0).hint
    expect(dica.length).toBeLessThanOrEqual(140)
    await expect(page.getByText(dica)).toBeVisible()
    expect(await pecaEm(page, origem)).not.toBeNull()
    await expect(page.getByTestId('lesson-step')).toHaveText(contador(primeira, 0))

    // sem penalidade: o lance certo segue valendo
    await jogar(page, esperado(primeira, 0))
    await expect(page.getByTestId('lesson-step')).toHaveText(contador(primeira, 1))
  })

  test('MAS-04 no lance errado da lição aparece o Pip pensando com a dica', async ({ page }) => {
    await abrirLicao(page, primeira)
    await jogarOutroLance(page, esperado(primeira, 0))
    const balao = page.getByRole('status').filter({ hasText: passo(primeira, 0).hint })
    await expect(balao).toBeVisible()
    await expect(balao.locator('[data-pip="pensando"] svg')).toHaveAttribute('aria-hidden', 'true')
    await expect(page.locator('[data-pip="errou"]')).toHaveCount(0)
  })

  test('MAS-03 no lance esperado aparece o Pip feliz com uma frase curta', async ({ page }) => {
    await abrirLicao(page, primeira)
    const frase = passo(primeira, 0).success
    expect(frase.length).toBeLessThanOrEqual(100)
    // a frase fica na tela só até o passo avançar: o observador da página registra quando ela apareceu
    await medirAte(page, '[role="status"]:has([data-pip="feliz"])', frase)
    await jogar(page, esperado(primeira, 0))
    expect(await tempoMedido(page)).toBeGreaterThanOrEqual(0)
  })

  test('UI-05 a pessoa joga pelo teclado e digitando, e o lance é anunciado em texto', async ({ page }) => {
    await abrirLicao(page, primeira)

    await jogarPeloTeclado(page, esperado(primeira, 0))
    await expect(page.getByTestId('lesson-step')).toHaveText(contador(primeira, 1))
    // a região do leitor de tela traz o lance em palavras: "Peão de e2 para e4"
    const lance = esperado(primeira, 0)
    await expect(
      page
        .locator('[aria-live]')
        .filter({ hasText: new RegExp(`de ${lance.slice(0, 2)} (para|captura) .*${lance.slice(2, 4)}`) }),
    ).toHaveCount(1)

    await digitarLance(page, esperado(primeira, 1))
    await expect(page.getByTestId('lesson-step')).toHaveText(contador(primeira, 2))
  })

  test('PRG-02 a primeira atividade do dia leva a sequência a 1', async ({ page }) => {
    await page.goto('/app')
    await expect(page.getByTestId('streak-count')).toHaveText('0')
    await expect(page.locator('.home-streak').getByText('Meta de hoje: 1 atividade')).toBeVisible()

    await abrirLicao(page, primeira)
    await concluir(page, primeira)

    await page.goto('/app')
    await expect(page.getByTestId('streak-count')).toHaveText('1')
    await expect(page.locator('.home-streak').getByText('Meta de hoje cumprida')).toBeVisible()
  })

  test('PRG-03 um dia inteiro sem atividade zera a sequência na próxima abertura', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-16T15:00:00-03:00'))
    await abrirLicao(page, primeira)
    await concluir(page, primeira)
    await page.goto('/app')
    await expect(page.getByTestId('streak-count')).toHaveText('1')

    // no dia seguinte, antes da atividade de hoje, a sequência ainda vale
    await page.clock.setFixedTime(new Date('2026-12-17T10:00:00-03:00'))
    await page.reload()
    await expect(page.getByTestId('streak-count')).toHaveText('1')
    await expect(page.locator('.home-streak').getByText('Meta de hoje: 1 atividade')).toBeVisible()

    // o dia 17 passou inteiro sem atividade: na abertura do dia 18 a sequência é 0
    await page.clock.setFixedTime(new Date('2026-12-18T10:00:00-03:00'))
    await page.reload()
    await expect(page.getByTestId('streak-count')).toHaveText('0')
  })

  test('API-01 a web fala só com /v1, na mesma origem', async ({ page }) => {
    const chamadas: string[] = []
    page.on('request', (request) => {
      if (request.resourceType() === 'fetch' || request.resourceType() === 'xhr') chamadas.push(request.url())
    })
    await abrirLicao(page, primeira)
    expect(chamadas).toContain('http://localhost/v1/content/trail')
    expect(chamadas).toContain(`http://localhost/v1/content/lessons/${primeira.id}`)
    // fora da api, só os arquivos estáticos das falas da aula
    for (const url of chamadas) expect(url).toMatch(/^http:\/\/localhost\/(v1\/|voz\/[0-9a-f]{12}\.(json|mp3)$)/)

    const saude = await page.request.get('/v1/health')
    expect(saude.status()).toBe(200)
    expect(await saude.json()).toMatchObject({ status: 'ok', db: 'ok' })
  })
})
