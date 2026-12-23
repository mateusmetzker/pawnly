import type { Locator, Page, TestInfo } from '@playwright/test'
import { type Licao, lerLicao, lerTrilha } from '../support/conteudo'
import { expect, test } from '../support/fixtures'
import { jogar } from '../support/tabuleiro'

// S2: a trilha inteira. Três níveis, bloqueio que explica, retomada no passo e a coroa ao fechar um nível.
// Títulos, minutos e lances vêm do conteúdo do checkout.
const niveis = lerTrilha().map((nivel) => ({ ...nivel, licoes: nivel.lessons.map(lerLicao) }))
const todas = niveis.flatMap((nivel) => nivel.licoes)
const [primeira, segunda, terceira] = todas as [Licao, Licao, Licao]

function exato(texto: string): RegExp {
  return new RegExp(`^${texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`)
}

/** A linha de uma lição na trilha, achada pelo título inteiro. */
function linha(page: Page, licao: Licao): Locator {
  return page.locator('.trail-level .les').filter({ has: page.locator('b', { hasText: exato(licao.title) }) })
}

function nivelNaTela(page: Page, titulo: string): Locator {
  return page.locator('.trail-level').filter({ has: page.locator('h2', { hasText: titulo }) })
}

function contador(licao: Licao, indice: number): string {
  return `Passo ${indice + 1} de ${licao.steps.length}`
}

function esperado(licao: Licao, indice: number): string {
  return licao.steps[indice]?.expected[0] as string
}

async function abrirTrilha(page: Page): Promise<void> {
  await page.goto('/app/trilha')
  await expect(page.getByRole('heading', { name: 'Sua trilha' })).toBeVisible()
  await expect(linha(page, primeira)).toBeVisible()
}

/** Joga os lances esperados da lição a partir do passo `de` até concluir. */
async function concluir(page: Page, licao: Licao, de = 0): Promise<void> {
  for (let indice = de; indice < licao.steps.length; indice++) {
    await expect(page.getByTestId('lesson-step')).toHaveText(contador(licao, indice))
    await jogar(page, esperado(licao, indice))
  }
  await expect(page.getByRole('heading', { name: 'Lição concluída' })).toBeVisible()
}

async function capturar(page: Page, info: TestInfo, nome: string): Promise<void> {
  await page.screenshot({ path: `test-results/telas/s02-${nome}-${info.project.name}.png`, fullPage: true })
}

test.describe('S2: a trilha completa', () => {
  test('LES-01 a trilha mostra os três níveis e cada lição com título, minutos e estado', async ({ page }, info) => {
    expect(niveis.map((nivel) => nivel.title)).toEqual(['Iniciante', 'Intermediário', 'Avançado'])
    expect(todas.length).toBeGreaterThanOrEqual(30)

    await abrirTrilha(page)
    await expect(page.getByText(`0 de ${todas.length} lições`)).toBeVisible()
    await expect(page.locator('.trail-level h2 > span:first-child')).toHaveText(niveis.map((nivel) => nivel.title))

    // pessoa nova: a primeira disponível, a segunda dizendo o que falta, o resto bloqueado; todas com os minutos
    for (const nivel of niveis) {
      const bloco = nivelNaTela(page, nivel.title)
      await expect(bloco.locator('.les')).toHaveCount(nivel.licoes.length)
      await expect(bloco.locator('.les b')).toHaveText(nivel.licoes.map((licao) => licao.title))
      for (const licao of nivel.licoes) {
        const estado =
          licao === primeira
            ? `${licao.minutes} min · disponível`
            : licao === segunda
              ? `Conclua "${primeira.title}" antes · ${licao.minutes} min`
              : `${licao.minutes} min · bloqueada`
        await expect(linha(page, licao).locator('small')).toHaveText(estado)
      }
    }
    await expect(nivelNaTela(page, 'Iniciante').locator('h2')).toContainText(`0 de ${niveis[0]?.licoes.length}`)
    await expect(nivelNaTela(page, 'Intermediário').locator('h2')).toContainText('Bloqueado')
    await expect(nivelNaTela(page, 'Avançado').locator('h2')).toContainText('Bloqueado')
    await capturar(page, info, 'trilha-nova')

    // com uma lição concluída: concluída, disponível e bloqueada aparecem juntas, e o progresso anda
    await linha(page, primeira).click()
    await concluir(page, primeira)
    await page.getByRole('link', { name: 'Voltar à trilha' }).click()
    await expect(linha(page, primeira).locator('small')).toHaveText(`${primeira.minutes} min · concluída`)
    await expect(linha(page, segunda).locator('small')).toHaveText(`${segunda.minutes} min · disponível`)
    await expect(linha(page, terceira).locator('small')).toHaveText(
      `Conclua "${segunda.title}" antes · ${terceira.minutes} min`,
    )
    await expect(page.getByText(`1 de ${todas.length} lições`)).toBeVisible()
    await expect(nivelNaTela(page, 'Iniciante').locator('h2')).toContainText(`1 de ${niveis[0]?.licoes.length}`)
    await expect(page.getByRole('progressbar', { name: 'Progresso da trilha' })).toHaveAttribute(
      'aria-valuenow',
      String(Math.round(100 / todas.length)),
    )
  })

  test('LES-06 tocar numa lição bloqueada mostra qual lição precisa ser concluída antes', async ({ page }, info) => {
    await abrirTrilha(page)
    // uma no meio do primeiro nível e a primeira do nível seguinte
    const noMeio = niveis[0]?.licoes[4] as Licao
    const antesDoMeio = niveis[0]?.licoes[3] as Licao
    const doOutroNivel = niveis[1]?.licoes[0] as Licao
    const ultimaDoPrimeiro = niveis[0]?.licoes.at(-1) as Licao

    await expect(linha(page, noMeio)).not.toContainText(antesDoMeio.title)
    await linha(page, noMeio).click()
    await expect(linha(page, noMeio)).toContainText(`Conclua "${antesDoMeio.title}" antes`)
    await expect(page.getByRole('status').filter({ hasText: 'Para abrir' })).toHaveText(
      `Para abrir "${noMeio.title}", conclua "${antesDoMeio.title}" antes.`,
    )
    await expect(page).toHaveURL(/\/app\/trilha$/)
    await expect(page.getByRole('grid')).toHaveCount(0)

    await linha(page, doOutroNivel).click()
    await expect(linha(page, doOutroNivel)).toContainText(`Conclua "${ultimaDoPrimeiro.title}" antes`)
    await expect(page.getByRole('status').filter({ hasText: 'Para abrir' })).toHaveText(
      `Para abrir "${doOutroNivel.title}", conclua "${ultimaDoPrimeiro.title}" antes.`,
    )
    await capturar(page, info, 'trilha-bloqueada')

    // pelo endereço, a lição bloqueada também diz qual vem antes e leva à que dá para fazer agora
    await page.goto(`/app/licao/${noMeio.id}`)
    await expect(
      page.getByText(`Antes desta lição vem "${antesDoMeio.title}". A sua próxima é "${primeira.title}".`),
    ).toBeVisible()
    await expect(page.getByRole('grid')).toHaveCount(0)
    await page.getByRole('link', { name: `Ir para "${primeira.title}"` }).click()
    await expect(page.getByTestId('lesson-step')).toHaveText(contador(primeira, 0))
  })

  test('LES-07 a lição em andamento retoma no mesmo passo ao recarregar a página e ao reabrir', async ({
    page,
    context,
  }, info) => {
    await page.goto(`/app/licao/${primeira.id}`)
    await expect(page.getByTestId('lesson-step')).toHaveText(contador(primeira, 0))
    await jogar(page, esperado(primeira, 0))
    await expect(page.getByTestId('lesson-step')).toHaveText(contador(primeira, 1))
    await jogar(page, esperado(primeira, 1))
    await expect(page.getByTestId('lesson-step')).toHaveText(contador(primeira, 2))
    const instrucao = primeira.steps[2]?.instruction as string
    await expect(page.getByText(instrucao)).toBeVisible()
    await capturar(page, info, 'licao')

    // recarregar a página
    await page.reload()
    await expect(page.getByTestId('lesson-step')).toHaveText(contador(primeira, 2))
    await expect(page.getByText(instrucao)).toBeVisible()

    // fechar a lição: a trilha mostra onde ela parou, e reabrir volta ao mesmo passo
    await page.getByRole('link', { name: 'Fechar lição' }).click()
    await expect(linha(page, primeira).locator('small')).toHaveText(
      `${primeira.minutes} min · passo 3 de ${primeira.steps.length}`,
    )
    await linha(page, primeira).click()
    await expect(page.getByTestId('lesson-step')).toHaveText(contador(primeira, 2))

    // outra aba do mesmo aparelho, aberta do zero
    const outra = await context.newPage()
    await outra.goto(`/app/licao/${primeira.id}`)
    await expect(outra.getByTestId('lesson-step')).toHaveText(contador(primeira, 2))
    await expect(outra.getByText(instrucao)).toBeVisible()
    await outra.close()

    // e a lição segue dali até o fim
    await concluir(page, primeira, 2)
  })

  test('MAS-06 ao concluir um nível da trilha aparece o Pip vitória, de coroa', async ({ page, diario }, info) => {
    // doze lições jogadas lance a lance, numa máquina carregada
    test.setTimeout(8 * 60_000)
    const nivel = niveis[0] as (typeof niveis)[number]
    const ultima = nivel.licoes.at(-1) as Licao
    const seguinte = niveis[1]?.licoes[0] as Licao

    for (const licao of nivel.licoes) {
      await page.goto(`/app/licao/${licao.id}`)
      if (licao !== ultima) {
        await concluir(page, licao)
        continue
      }
      // antes do último lance do nível não há comemoração
      for (let indice = 0; indice < licao.steps.length - 1; indice++) {
        await expect(page.getByTestId('lesson-step')).toHaveText(contador(licao, indice))
        await jogar(page, esperado(licao, indice))
      }
      await expect(page.getByTestId('lesson-step')).toHaveText(contador(licao, licao.steps.length - 1))
      await expect(page.locator('[data-pip="vitoria"]')).toHaveCount(0)
      await jogar(page, esperado(licao, licao.steps.length - 1))
    }

    const festa = page.locator('.celeb')
    await expect(festa.getByRole('status')).toHaveText(`Você concluiu o nível ${nivel.title} da trilha. Que conquista!`)
    await expect(festa.locator('[data-pip="vitoria"] svg')).toHaveAttribute('aria-hidden', 'true')
    // a coroa: o traço de cinco pontas acima da cabeça do Pip
    await expect(festa.locator('[data-pip="vitoria"] [data-layer="rosto-vitoria"]')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Lição concluída' })).toBeVisible()
    await expect(page.getByRole('link', { name: `Próxima lição: ${seguinte.title}` })).toBeVisible()
    await capturar(page, info, 'nivel-concluido')

    // a trilha mostra o nível fechado e o seguinte aberto
    await page.getByRole('link', { name: 'Voltar à trilha' }).click()
    await expect(nivelNaTela(page, nivel.title).locator('h2')).toContainText(
      `${nivel.licoes.length} de ${nivel.licoes.length}`,
    )
    await expect(nivelNaTela(page, 'Intermediário').locator('h2')).toContainText(`0 de ${niveis[1]?.licoes.length}`)
    await expect(linha(page, seguinte).locator('small')).toHaveText(`${seguinte.minutes} min · disponível`)
    await expect(page.getByText(`${nivel.licoes.length} de ${todas.length} lições`)).toBeVisible()
    await capturar(page, info, 'trilha-nivel-concluido')

    // "Continuar" guarda a comemoração
    await festa.getByRole('button', { name: 'Continuar' }).click()
    await expect(page.locator('[data-pip="vitoria"]')).toHaveCount(0)

    expect(diario.errosDePagina).toEqual([])
    expect(diario.errosDeConsole).toEqual([])
  })
})
