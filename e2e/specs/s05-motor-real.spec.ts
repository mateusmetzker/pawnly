import type { Page } from '@playwright/test'
import { expect, test } from '../support/fixtures'
import { pecaEm } from '../support/tabuleiro'
import { comecarPartida, esperarLances, jogarLanceLegal, lances, medirResposta, tempoDaResposta } from './s05-apoio'

// S5: a partida contra o Stockfish de verdade, em WASM, no Web Worker. Nenhuma chave de motor
// roteirizado é posta aqui. O tempo de cada resposta é medido dentro da página.

const MOTOR = /\/engine\/stockfish-19-lite-single\.(js|wasm)$/

/** Anota os arquivos do motor que a página pediu, com o status e o tipo de cada resposta. */
function observarMotor(page: Page): Map<string, { status: number; tipo: string }> {
  const respostas = new Map<string, { status: number; tipo: string }>()
  page.on('response', (response) => {
    const url = new URL(response.url())
    if (MOTOR.test(url.pathname)) {
      respostas.set(url.pathname, { status: response.status(), tipo: response.headers()['content-type'] ?? '' })
    }
  })
  return respostas
}

/** Lances calmos de desenvolvimento para as brancas; o que não for legal na hora é pulado. */
const DESENVOLVIMENTO = ['e2e3', 'g1f3', 'f1e2', 'e1g1', 'd2d3', 'b1d2', 'c2c3', 'h2h3', 'a2a3', 'f1e1']

/**
 * Joga até `quantos` lances da pessoa e mede, em cada um, o tempo entre o
 * lance dela e a resposta da CPU aparecer. Para antes se a partida acabar.
 */
async function medirRespostas(page: Page, quantos: number): Promise<number[]> {
  const tempos: number[] = []
  const fila = [...DESENVOLVIMENTO]
  for (let lance = 0; lance < quantos; lance++) {
    const antes = Number(await lances(page).getAttribute('data-plies'))
    await medirResposta(page, antes + 2)
    const jogado = await jogarLanceLegal(page, fila)
    if (fila.includes(jogado)) fila.splice(fila.indexOf(jogado), 1)
    tempos.push(await tempoDaResposta(page))
    await esperarLances(page, antes + 2)
    if ((await page.getByTestId('game-result').count()) > 0) break
    await expect(page.getByTestId('game-turn')).toHaveText('Sua vez')
  }
  return tempos
}

test.describe('S5: contra o Stockfish de verdade', () => {
  test('PLY-03 no nível 1, cada resposta do Stockfish aparece em até 3 segundos', async ({ page, diario }) => {
    const motor = observarMotor(page)
    await comecarPartida(page, { nivel: 1 })
    expect(await page.evaluate(() => localStorage.getItem('pawnly-engine'))).toBeNull()

    const tempos = await medirRespostas(page, 6)
    expect(tempos.length).toBeGreaterThanOrEqual(4)
    for (const ms of tempos) {
      expect(ms).toBeGreaterThan(0)
      expect(ms).toBeLessThanOrEqual(3000)
    }

    // foi o motor de verdade: o worker e o WASM vieram da própria origem, e o WASM compilou sob a CSP
    expect(motor.get('/engine/stockfish-19-lite-single.js')?.status).toBe(200)
    expect(motor.get('/engine/stockfish-19-lite-single.wasm')).toEqual({ status: 200, tipo: 'application/wasm' })
    await expect(page.getByText('O computador não respondeu')).toHaveCount(0)
    expect(diario.errosDePagina).toEqual([])
    expect(diario.errosDeConsole).toEqual([])
    expect(diario.violacoesCsp).toEqual([])
  })

  test('PLY-03 no nível 6, a resposta do Stockfish aparece em até 3 segundos', async ({ page }) => {
    await comecarPartida(page, { nivel: 6 })
    const tempos = await medirRespostas(page, 3)
    expect(tempos).toHaveLength(3)
    for (const ms of tempos) expect(ms).toBeLessThanOrEqual(3000)
  })

  test('PLY-03 no nível 8, a resposta do Stockfish aparece em até 8 segundos', async ({ page }) => {
    await comecarPartida(page, { nivel: 8 })
    const tempos = await medirRespostas(page, 3)
    expect(tempos).toHaveLength(3)
    for (const ms of tempos) expect(ms).toBeLessThanOrEqual(8000)
  })

  test('PLY-01 de pretas, o Stockfish abre a partida com um lance legal das brancas', async ({ page }) => {
    await comecarPartida(page, { cor: 'Pretas', nivel: 1 })
    await esperarLances(page, 1)
    await expect(page.getByTestId('game-turn')).toHaveText('Sua vez')
    // um lance das brancas saiu da posição inicial: alguma peça branca deixou a sua casa
    const casasIniciais = ['a2', 'b2', 'c2', 'd2', 'e2', 'f2', 'g2', 'h2', 'b1', 'g1']
    const vazias = []
    for (const casa of casasIniciais) if ((await pecaEm(page, casa)) === null) vazias.push(casa)
    expect(vazias).toHaveLength(1)
  })

  test('PLY-07 a dica do Stockfish destaca a origem e o destino de um lance da pessoa', async ({ page }) => {
    await comecarPartida(page, { nivel: 1 })
    await page.getByRole('button', { name: 'Dica' }).click()
    await expect(page.locator('[data-hl]')).toHaveCount(2)
    await expect(page.getByTestId('game-notice')).toContainText('Dica:')

    // a origem tem uma peça branca e o destino é um lance dela: tocar nas duas casas joga o lance
    const casas = await page
      .locator('[data-hl]')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-hl')))
    const comPeca = []
    for (const casa of casas) if (((await pecaEm(page, casa ?? '')) ?? '').startsWith('w')) comPeca.push(casa)
    expect(comPeca).toHaveLength(1)
    const origem = comPeca[0] as string
    const destino = casas.find((casa) => casa !== origem) as string
    await page.locator(`[role="grid"] [data-sq="${origem}"]`).click()
    await expect(page.locator(`[data-dest="${destino}"]`)).toHaveCount(1)
    await page.locator(`[role="grid"] [data-sq="${destino}"]`).click()
    await esperarLances(page, 2)
  })
})
