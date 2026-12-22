import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Page } from '@playwright/test'
import { Chess } from 'chess.js'
import { expect, test } from '../support/fixtures'
import { jogar, pecaEm } from '../support/tabuleiro'

// S4: um convidado treina aberturas contra a CPU, que varia a resposta a cada treino.
// Nomes, lances e explicações vêm do conteúdo do checkout.

interface Lance {
  san: string
  why: string
}
interface Variacao {
  id: string
  name: string
  tip: string
  keyIdeas: string[]
  line: Lance[]
}
interface Abertura {
  id: string
  name: string
  color: 'white' | 'black'
  level: string
  variations: Variacao[]
}

const PASTA = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'packages', 'content', 'data', 'openings')
const aberturas = readdirSync(PASTA)
  .filter((arquivo) => arquivo.endsWith('.json'))
  .sort()
  .map((arquivo) => JSON.parse(readFileSync(join(PASTA, arquivo), 'utf8')) as Abertura)

function abertura(cor: 'white' | 'black'): Abertura {
  const achada = aberturas.find((item) => item.color === cor)
  if (!achada) throw new Error(`não há abertura de ${cor}`)
  return achada
}

const BRANCAS = abertura('white')
const PRETAS = abertura('black')

function lancesUci(variacao: Variacao): string[] {
  const jogo = new Chess()
  return variacao.line.map((lance) => {
    const feito = jogo.move(lance.san)
    return `${feito.from}${feito.to}${feito.promotion ?? ''}`
  })
}

const daPessoa = (alvo: Abertura, indice: number) => (indice % 2 === 0) === (alvo.color === 'white')

function contagem(vistas: number, total: number): string {
  return `${vistas} de ${total} ${total === 1 ? 'variação' : 'variações'}`
}

async function abrirTreino(page: Page, alvo: Abertura): Promise<void> {
  await page.goto(`/app/aberturas/${alvo.id}`)
  await pularAula(page)
}

/** A aula vem antes do treino (s13): estas specs pulam por ela. */
async function pularAula(page: Page): Promise<void> {
  await expect(page.getByTestId('aula-variacao')).toBeVisible()
  await page.getByRole('button', { name: 'Pular para o treino' }).click()
  await expect(page.getByTestId('opening-variation')).toBeVisible()
}

async function variacaoNaTela(page: Page, alvo: Abertura): Promise<Variacao> {
  const texto = await page.getByTestId('opening-variation').textContent()
  const achada = alvo.variations.find((item) => texto === `Variação: ${item.name}`)
  if (!achada) throw new Error(`a tela mostra "${texto}", que não é variação de ${alvo.id}`)
  return achada
}

async function escolher(page: Page, variacao: Variacao): Promise<void> {
  await page.getByRole('button', { name: 'Escolher a variação' }).click()
  await page
    .getByRole('region', { name: 'Variações do repertório' })
    .getByRole('button', { name: new RegExp(variacao.name) })
    .click()
  await pularAula(page)
  await expect(page.getByTestId('opening-variation')).toHaveText(`Variação: ${variacao.name}`)
}

/** Joga a linha até `ate` lances, conferindo a explicação de cada um contra o nó do conteúdo. */
async function jogarLinha(page: Page, alvo: Abertura, variacao: Variacao, ate = variacao.line.length): Promise<void> {
  const ucis = lancesUci(variacao)
  for (let indice = 0; indice < ate; indice++) {
    const porque = (variacao.line[indice] as Lance).why
    expect(porque.length).toBeLessThanOrEqual(280)
    if (daPessoa(alvo, indice)) {
      await expect(page.getByTestId('opening-turn')).toHaveText('Sua vez')
      await jogar(page, ucis[indice] as string)
      await expect(page.getByTestId('opening-you-why')).toHaveText(porque)
    } else {
      await expect(page.getByTestId('opening-cpu-why')).toHaveText(porque)
    }
  }
}

test.describe('S4: treino de aberturas', () => {
  test('OPN-01 a lista traz as 6 aberturas com nome, cor, nível e variações vistas do total', async ({ page }) => {
    await page.goto('/app/aberturas')
    expect(aberturas.length).toBeGreaterThanOrEqual(6)
    const lista = page.getByRole('list', { name: 'Aberturas do repertório' })
    await expect(lista.getByRole('listitem')).toHaveCount(aberturas.length)
    for (const item of aberturas) {
      expect(item.variations.length).toBeGreaterThanOrEqual(3)
      const linha = lista.getByRole('link', { name: new RegExp(`^\\W*${item.name}\\s*De (Brancas|Pretas)`) })
      await expect(linha).toContainText(item.color === 'white' ? 'De Brancas' : 'De Pretas')
      await expect(linha).toContainText(item.level)
      await expect(linha).toContainText(contagem(0, item.variations.length))
    }
  })

  test('OPN-02 treinar a mesma abertura 3 vezes mostra variação diferente da anterior, lance a lance explicado', async ({
    page,
    diario,
  }) => {
    test.setTimeout(240_000)
    const total = BRANCAS.variations.length
    const jogadas: string[] = []
    for (let vez = 0; vez < 3; vez++) {
      await abrirTreino(page, BRANCAS)
      const variacao = await variacaoNaTela(page, BRANCAS)
      expect(variacao.id).not.toBe(jogadas.at(-1))
      // MAS-05: o Pip diz o nome da variação sorteada e o que ela tem de especial
      await expect(page.getByText(`Variação sorteada: ${variacao.name}, ${variacao.tip}.`)).toBeVisible()
      jogadas.push(variacao.id)

      await jogarLinha(page, BRANCAS, variacao)

      await expect(page.getByRole('heading', { name: 'Resumo da linha' })).toBeVisible()
      for (const ideia of variacao.keyIdeas) await expect(page.getByTestId('opening-ideas')).toContainText(ideia)
      await expect(page.getByRole('button', { name: 'Repetir esta variação' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Treinar outra variação' })).toBeVisible()
      await expect(page.getByTestId('opening-result')).toHaveText('Variação vista')
      await expect(page.getByTestId('opening-seen')).toHaveText(contagem(new Set(jogadas).size, total))
      await expect(page.getByTestId('opening-streak')).toHaveText('1 dia seguido')
    }
    expect(new Set(jogadas).size).toBeGreaterThanOrEqual(2)

    // o progresso está no aparelho: a lista mostra o que foi visto depois de recarregar
    await page.goto('/app/aberturas')
    await expect(page.getByRole('link', { name: new RegExp(BRANCAS.name) })).toContainText(
      contagem(new Set(jogadas).size, total),
    )
    await page.goto('/app')
    await expect(page.getByTestId('streak-count')).toHaveText('1')

    expect(diario.errosDePagina).toEqual([])
    expect(diario.errosDeConsole).toEqual([])
  })

  test('OPN-05 o lance fora do livro avisa, mostra o do livro e oferece desfazer ou continuar', async ({ page }) => {
    const variacao = BRANCAS.variations[0] as Variacao
    await abrirTreino(page, BRANCAS)
    await escolher(page, variacao)

    await jogar(page, 'a2a3')
    const aviso = page.getByTestId('opening-off-book')
    await expect(aviso).toContainText('Esse lance sai do livro.')
    await expect(page.getByTestId('opening-book-why')).toHaveText((variacao.line[0] as Lance).why)
    await aviso.getByRole('button', { name: 'Desfazer' }).click()
    await expect(aviso).toHaveCount(0)
    expect(await pecaEm(page, 'a2')).toBe('wp')

    await jogar(page, 'a2a3')
    await aviso.getByRole('button', { name: 'Continuar mesmo assim' }).click()
    await expect(page.getByRole('heading', { name: 'Resumo da linha' })).toBeVisible()
    await expect(page.getByTestId('opening-result')).toHaveText('Ainda não conta como vista')
    await expect(page.getByTestId('opening-seen')).toHaveText(contagem(0, BRANCAS.variations.length))
  })

  test('OPN-10 a pessoa escolhe a variação e, de Pretas, a CPU abre o jogo', async ({ page }) => {
    await abrirTreino(page, PRETAS)
    const sorteada = await variacaoNaTela(page, PRETAS)
    const escolhida = PRETAS.variations.find((item) => item.id !== sorteada.id) as Variacao
    await escolher(page, escolhida)
    await expect(page.getByText(`Variação escolhida: ${escolhida.name}, ${escolhida.tip}.`)).toBeVisible()
    await jogarLinha(page, PRETAS, escolhida, 4)
    await expect(page.getByTestId('opening-line')).toContainText('1. e4')
  })
})
