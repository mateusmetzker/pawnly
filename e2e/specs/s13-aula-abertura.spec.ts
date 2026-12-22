import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Chess } from 'chess.js'
import { expect, test } from '../support/fixtures'
import { jogar, pecaEm } from '../support/tabuleiro'
import { comecarPartida, esperarLances, usarMotorRoteirizado } from './s05-apoio'

// A aula antes do treino, uma defesa contra 1.d4 e o nome da abertura na partida, na stack inteira.

interface Fala {
  texto: string
  voz: string
}
interface Variacao {
  id: string
  name: string
  line: { san: string; why: string; voz: string }[]
  aula: { abre: Fala; ideias: Fala[] }
}

const ARQUIVO = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../packages/content/data/openings/07-gambito-da-dama-recusado.json',
)
const abertura = JSON.parse(readFileSync(ARQUIVO, 'utf8')) as { id: string; name: string; variations: Variacao[] }
const variacao = abertura.variations[0] as Variacao
const ucis = (() => {
  const jogo = new Chess()
  return variacao.line.map((lance) => {
    const feito = jogo.move(lance.san)
    return `${feito.from}${feito.to}${feito.promotion ?? ''}`
  })
})()
const AULA = `/app/aberturas/${abertura.id}?variacao=${variacao.id}`

test.describe('S13: aula de abertura', () => {
  test('AB-34 a pessoa assiste a aula de uma defesa nova e treina a mesma variação', async ({ page, diario }) => {
    test.setTimeout(240_000)
    await page.goto(AULA)
    await expect(page.getByTestId('aula-variacao')).toHaveText(`Variação: ${variacao.name}`)
    await expect(page.getByTestId('aula-legenda')).toHaveText(variacao.aula.abre.texto)
    // avança lance a lance: tabuleiro, seta e porquê
    for (const [indice, uci] of ucis.entries()) {
      await page.getByRole('button', { name: 'Avançar um lance' }).click()
      await expect(page.getByTestId('aula-legenda')).toHaveText(variacao.line[indice]?.why ?? '')
      await expect(page.locator(`[data-seta="${uci}"]`)).toHaveCount(1)
      expect(await pecaEm(page, uci.slice(2, 4))).not.toBeNull()
    }
    await page.getByRole('button', { name: 'Avançar um lance' }).click()
    await expect(page.getByTestId('aula-legenda')).toHaveText(variacao.aula.ideias[0]?.texto ?? '')
    await page.getByRole('button', { name: 'Treinar esta variação' }).click()
    await expect(page.getByTestId('opening-variation')).toHaveText(`Variação: ${variacao.name}`)
    await expect(page.getByTestId('opening-turn')).toHaveText('Sua vez')
    await jogar(page, ucis[1] as string)
    await expect(page.getByTestId('opening-you-why')).toHaveText(variacao.line[1]?.why ?? '')
    expect(diario.errosDePagina).toEqual([])
  })

  test('AB-34 o áudio da aula é servido pela web', async ({ page }) => {
    await page.goto(AULA)
    for (const fala of [variacao.aula.abre, variacao.line[0] as { voz: string }]) {
      const audio = await page.request.get(`/voz/${fala.voz}.mp3`)
      expect(audio.status()).toBe(200)
      expect(audio.headers()['content-type']).toContain('audio/mpeg')
    }
  })

  test('AB-34 a partida mostra o nome da abertura e tocar nele abre a aula', async ({ page }) => {
    // o computador joga de Brancas: 1.d4 2.c4 3.Cc3
    await usarMotorRoteirizado(page, { moves: ['d2d4', 'c2c4', 'b1c3'] })
    await comecarPartida(page, { cor: 'Pretas' })
    await esperarLances(page, 1)
    await jogar(page, 'd7d5')
    await esperarLances(page, 3)
    await jogar(page, 'e7e6')
    await esperarLances(page, 5)
    const nome = page.getByTestId('game-opening').getByRole('link')
    await expect(nome).toContainText(abertura.name)
    await nome.click()
    await expect(page.getByTestId('aula-variacao')).toBeVisible()
    await page.goto('/app/jogar')
    await esperarLances(page, 5)
  })
})
