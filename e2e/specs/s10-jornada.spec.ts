import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Page } from '@playwright/test'
import { Chess } from 'chess.js'
import { type Licao, licoesNaOrdem } from '../support/conteudo'
import { expect, test } from '../support/fixtures'
import { jogar } from '../support/tabuleiro'
import { abrir as abrirQuebraCabeca, resolver } from './s03-apoio'
import { comecarPartida, jogarLinha, lancesDaCpu, MATE_DO_PASTOR, usarMotorRoteirizado } from './s05-apoio'

// S10: a jornada pelas quatro atividades, uma por dia. Cada uma, sozinha, conta o dia dela:
// se uma não contasse, a sequência não chegaria ao número seguinte (PRG-01).

interface Abertura {
  id: string
  color: 'white' | 'black'
  variations: { id: string; name: string; line: { san: string }[] }[]
}

const PASTA = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'packages', 'content', 'data', 'openings')
const abertura = readdirSync(PASTA)
  .filter((arquivo) => arquivo.endsWith('.json'))
  .sort()
  .map((arquivo) => JSON.parse(readFileSync(join(PASTA, arquivo), 'utf8')) as Abertura)
  .find((item) => item.color === 'white') as Abertura

const licoes = licoesNaOrdem()
const primeira = licoes[0] as Licao

// 23:30 em São Paulo já é o dia seguinte em UTC: o dia contado tem de ser o do fuso da pessoa.
const DIAS = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17']
const aNoite = (dia: string) => new Date(`${dia}T23:30:00-03:00`)

async function sequencia(page: Page, dias: number): Promise<void> {
  await page.goto('/app')
  await expect(page.getByTestId('streak-count')).toHaveText(String(dias))
  await expect(page.locator('.home-streak').getByText('Meta de hoje cumprida')).toBeVisible()
}

async function fazerLicao(page: Page): Promise<void> {
  await page.goto(`/app/licao/${primeira.id}`)
  for (const [indice, passo] of primeira.steps.entries()) {
    await expect(page.getByTestId('lesson-step')).toHaveText(`Passo ${indice + 1} de ${primeira.steps.length}`)
    await jogar(page, passo.expected[0] as string)
  }
  await expect(page.getByRole('heading', { name: 'Lição concluída' })).toBeVisible()
}

async function fazerLinhaDeAbertura(page: Page): Promise<void> {
  await page.goto(`/app/aberturas/${abertura.id}`)
  await page.getByRole('button', { name: 'Pular para o treino' }).click()
  const rotulo = page.getByTestId('opening-variation')
  await expect(rotulo).toBeVisible()
  const nome = ((await rotulo.textContent()) ?? '').replace('Variação: ', '')
  const variacao = abertura.variations.find((item) => item.name === nome)
  if (!variacao) throw new Error(`variação desconhecida na tela: ${nome}`)
  const jogo = new Chess()
  for (const [indice, lance] of variacao.line.entries()) {
    const feito = jogo.move(lance.san)
    if (indice % 2 !== 0) continue
    await expect(page.getByTestId('opening-turn')).toHaveText('Sua vez')
    await jogar(page, `${feito.from}${feito.to}${feito.promotion ?? ''}`)
  }
  await expect(page.getByTestId('opening-result')).toHaveText('Variação vista')
}

async function fazerPartida(page: Page): Promise<void> {
  await comecarPartida(page)
  await jogarLinha(page, MATE_DO_PASTOR)
  await expect(page.getByTestId('game-result')).toBeVisible()
}

test.describe('S10: jornada pelas quatro atividades', () => {
  test('PRG-01 lição, quebra-cabeça, linha de abertura e partida contam cada um o seu dia, no fuso da pessoa', async ({
    page,
    diario,
  }) => {
    test.setTimeout(300_000)
    await usarMotorRoteirizado(page, { moves: lancesDaCpu(MATE_DO_PASTOR) })
    const atividades = [
      fazerLicao,
      async (tela: Page) => resolver(tela, await abrirQuebraCabeca(tela)),
      fazerLinhaDeAbertura,
      fazerPartida,
    ]
    for (const [indice, atividade] of atividades.entries()) {
      await page.clock.setFixedTime(aNoite(DIAS[indice] as string))
      // antes da atividade do dia, a sequência ainda é a de ontem
      await page.goto('/app')
      await expect(page.getByTestId('streak-count')).toHaveText(String(indice))
      await atividade(page)
      await sequencia(page, indice + 1)
    }

    await page.goto('/app/progresso')
    await expect(page.getByTestId('progress-streak')).toHaveText('4')
    await expect(page.getByTestId('progress-lessons')).toHaveText(`1 de ${licoes.length}`)
    await expect(page.getByTestId('progress-rating')).not.toHaveText('600')
    await expect(page.getByTestId('progress-openings')).toContainText(/^1\s*(de|\/)/)
    await expect(page.getByTestId('progress-games-wins')).toContainText('1')
    for (const dia of DIAS) await expect(page.locator(`.week i.on[data-date="${dia}"]`)).toHaveCount(1)
    await expect(page.locator('.week i.on')).toHaveCount(DIAS.length)

    expect(diario.errosDePagina).toEqual([])
    expect(diario.errosDeConsole).toEqual([])
    expect(diario.violacoesCsp).toEqual([])
  })
})
