import type { BrowserContext, Page } from '@playwright/test'
import { type Licao, licoesNaOrdem } from '../support/conteudo'
import { expect, test } from '../support/fixtures'
import { jogar, pecaEm } from '../support/tabuleiro'
import { comecarPartida, esperarLances, jogarLinha, textoDosLances, usarMotorRoteirizado } from './s05-apoio'

// S7: versão nova do app (PWA-05). O navegador acha a versão nova, o app oferece "Atualizar" e a
// troca só acontece no clique, com a pessoa no meio de uma lição ou de uma partida.

const primeira = licoesNaOrdem()[0] as Licao

function contador(indice: number): string {
  return `Passo ${indice + 1} de ${primeira.steps.length}`
}

function esperado(indice: number): string {
  return primeira.steps[indice]?.expected[0] as string
}

/**
 * Faz o aparelho começar numa versão anterior do app: o primeiro `sw.js` que o navegador baixa
 * chega com uma linha a mais. Quando ele procurar atualização, o `sw.js` do servidor é diferente, e
 * isso é, para o navegador, uma versão nova.
 */
async function comecarNaVersaoAnterior(context: BrowserContext): Promise<void> {
  let primeiro = true
  await context.route('**/sw.js', async (route) => {
    if (!primeiro) {
      await route.continue()
      return
    }
    primeiro = false
    const resposta = await route.fetch()
    await route.fulfill({ response: resposta, body: `${await resposta.text()}\n// versão anterior (e2e)\n` })
  })
}

/** O que o navegador faz sozinho ao navegar e de tempos em tempos: procurar um `sw.js` novo. */
async function navegadorProcuraAtualizacao(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const registro = await navigator.serviceWorker.getRegistration()
    await registro?.update()
  })
}

function versoes(page: Page): Promise<{ esperando: boolean; ativa: string | null }> {
  return page.evaluate(async () => {
    const registro = await navigator.serviceWorker.getRegistration()
    return { esperando: Boolean(registro?.waiting), ativa: registro?.active?.state ?? null }
  })
}

/** Conta quantas vezes a página carregou: uma recarga que ninguém pediu aparece aqui. */
function contarCargas(page: Page): () => number {
  let cargas = 0
  page.on('load', () => {
    cargas++
  })
  return () => cargas
}

test.describe('S7: versão nova do app', () => {
  test('PWA-05 a versão nova é oferecida em "Atualizar" e só entra no clique, sem tirar a pessoa do que está fazendo', async ({
    page,
    context,
    diario,
  }) => {
    expect(primeira.steps.length, 'a primeira lição precisa de pelo menos três passos').toBeGreaterThanOrEqual(3)
    await comecarNaVersaoAnterior(context)
    const cargas = contarCargas(page)

    await page.goto(`/app/licao/${primeira.id}`)
    await expect(page.getByTestId('lesson-step')).toHaveText(contador(0))
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)

    const atualizar = page.getByRole('button', { name: 'Atualizar', exact: true })
    await expect(atualizar).toHaveCount(0)

    // a pessoa está no meio da lição quando a versão nova chega
    await jogar(page, esperado(0))
    await expect(page.getByTestId('lesson-step')).toHaveText(contador(1))
    await navegadorProcuraAtualizacao(page)

    await expect(atualizar).toBeVisible()
    await expect(page.getByRole('status').filter({ hasText: 'Tem uma versão nova do Pawnly.' })).toBeVisible()

    // nada foi interrompido: a página não recarregou, o passo é o mesmo e a versão nova só espera
    expect(cargas()).toBe(1)
    await expect(page.getByTestId('lesson-step')).toHaveText(contador(1))
    expect(await versoes(page)).toEqual({ esperando: true, ativa: 'activated' })

    // e a pessoa segue jogando com o aviso na tela
    await jogar(page, esperado(1))
    await expect(page.getByTestId('lesson-step')).toHaveText(contador(2))
    expect(cargas()).toBe(1)
    await expect(atualizar).toBeVisible()

    // no clique a versão nova assume e a página recarrega, uma vez
    await atualizar.click()
    await expect.poll(cargas).toBe(2)
    await expect(page.getByRole('grid')).toBeVisible()
    await expect.poll(() => versoes(page)).toEqual({ esperando: false, ativa: 'activated' })
    await expect(atualizar).toHaveCount(0)

    // a lição volta no passo em que a pessoa estava
    await expect(page).toHaveURL(new RegExp(`/app/licao/${primeira.id}$`))
    await expect(page.getByTestId('lesson-step')).toHaveText(contador(2))
    expect(cargas()).toBe(2)
    expect(diario.errosDePagina).toEqual([])
  })

  test('PWA-05 no meio de uma partida, a versão nova não interrompe o jogo, e depois de "Atualizar" ela continua', async ({
    page,
    context,
    diario,
  }) => {
    await comecarNaVersaoAnterior(context)
    // a CPU demora um pouco: a versão nova chega com ela pensando
    await usarMotorRoteirizado(page, { moves: ['e7e5', 'b8c6', 'g8f6', 'd7d6'], delayMs: 2000 })
    const cargas = contarCargas(page)
    await comecarPartida(page)
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
    await jogarLinha(page, ['e2e4', 'e7e5'])

    await jogar(page, 'g1f3')
    await navegadorProcuraAtualizacao(page)
    const atualizar = page.getByRole('button', { name: 'Atualizar', exact: true })
    await expect(atualizar).toBeVisible()

    // nada foi interrompido: a mesma página, e a CPU responde com o aviso na tela
    await esperarLances(page, 4)
    expect(cargas()).toBe(1)
    await expect(page.getByTestId('game-turn')).toHaveText('Sua vez')
    expect(await versoes(page)).toEqual({ esperando: true, ativa: 'activated' })

    // a pessoa atualiza quando quer, aqui logo depois do próprio lance
    await jogar(page, 'f1c4')
    await esperarLances(page, 5)
    await atualizar.click()
    await expect.poll(cargas).toBe(2)

    // a partida volta na mesma posição, a CPU responde e o jogo segue
    await esperarLances(page, 6)
    await expect(atualizar).toHaveCount(0)
    expect(await textoDosLances(page)).toBe('1. e4 e5 2. Cf3 Cc6 3. Bc4 Cf6')
    expect(await pecaEm(page, 'c4')).toBe('wb')
    expect(await pecaEm(page, 'f6')).toBe('bn')
    await jogar(page, 'd2d3')
    await esperarLances(page, 8)
    expect(cargas()).toBe(2)
    expect(diario.errosDePagina).toEqual([])
  })

  test('PWA-05 com o app aberto, a versão nova é achada quando a pessoa volta para a aba', async ({
    page,
    context,
  }) => {
    await comecarNaVersaoAnterior(context)
    const cargas = contarCargas(page)
    await page.goto('/app')
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
    const atualizar = page.getByRole('button', { name: 'Atualizar', exact: true })
    await expect(atualizar).toHaveCount(0)

    // o navegador avisa a página quando a aba volta a ficar visível
    await page.evaluate(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })

    await expect(atualizar).toBeVisible()
    expect(cargas()).toBe(1)
  })

  test('PWA-05 quem não atualiza na hora continua com a versão em uso e vê a oferta de novo na próxima abertura', async ({
    page,
    context,
  }) => {
    await comecarNaVersaoAnterior(context)
    await page.goto('/app')
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
    await navegadorProcuraAtualizacao(page)
    const atualizar = page.getByRole('button', { name: 'Atualizar', exact: true })
    await expect(atualizar).toBeVisible()

    // a pessoa segue usando o app e o abre de novo mais tarde, sem ter clicado
    await page.getByRole('link', { name: 'Trilha', exact: true }).click()
    await expect(atualizar).toBeVisible()
    await page.reload()

    await expect(atualizar).toBeVisible()
    expect(await versoes(page)).toEqual({ esperando: true, ativa: 'activated' })
  })

  test('PWA-05 com o app em duas abas, atualizar numa não recarrega a outra, e nela "Atualizar" continua valendo', async ({
    page,
    context,
  }) => {
    await comecarNaVersaoAnterior(context)
    const cargas = contarCargas(page)
    await page.goto('/app')
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)

    const outra = await context.newPage()
    const cargasDaOutra = contarCargas(outra)
    await outra.goto(`/app/licao/${primeira.id}`)
    await expect(outra.getByTestId('lesson-step')).toHaveText(contador(0))
    await navegadorProcuraAtualizacao(page)

    const atualizar = page.getByRole('button', { name: 'Atualizar', exact: true })
    const atualizarNaOutra = outra.getByRole('button', { name: 'Atualizar', exact: true })
    await expect(atualizar).toBeVisible()
    await expect(atualizarNaOutra).toBeVisible()

    await atualizar.click()
    await expect.poll(cargas).toBe(2)
    await expect(atualizar).toHaveCount(0)

    // a outra aba segue como estava: mesma página, mesmo passo, e a oferta continua lá
    await expect(atualizarNaOutra).toBeVisible()
    await expect(outra.getByTestId('lesson-step')).toHaveText(contador(0))
    expect(cargasDaOutra()).toBe(1)

    await atualizarNaOutra.click()
    await expect.poll(cargasDaOutra).toBe(2)
    await expect(outra.getByTestId('lesson-step')).toHaveText(contador(0))
    await expect(atualizarNaOutra).toHaveCount(0)
  })

  test('PWA-05 sem versão nova, nada recarrega: nem quando o service worker assume, nem ao procurar atualização', async ({
    page,
  }) => {
    const cargas = contarCargas(page)
    await page.goto('/app')
    // primeira visita: o service worker instala e assume a página aberta
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)

    await navegadorProcuraAtualizacao(page)

    await expect.poll(() => versoes(page)).toEqual({ esperando: false, ativa: 'activated' })
    await expect(page.getByRole('button', { name: 'Atualizar', exact: true })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Trilha', exact: true })).toBeVisible()
    expect(cargas()).toBe(1)
  })

  test('PWA-05 o service worker e a página não ficam em cache HTTP, para a versão nova ser achada', async ({
    request,
  }) => {
    for (const caminho of ['/sw.js', '/index.html', '/app']) {
      const resposta = await request.get(caminho)
      expect(resposta.status(), caminho).toBe(200)
      expect(resposta.headers()['cache-control'], caminho).toBe('no-cache')
    }
  })
})
