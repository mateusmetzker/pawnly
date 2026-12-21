import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, type Page, type TestInfo } from '@playwright/test'
import { jogar } from '../support/tabuleiro'

/**
 * Apoio das specs do S3. Os quebra-cabeças vêm do conteúdo do checkout: a spec
 * lê o que a tela está mostrando (`data-puzzle-id`) e joga a solução guardada,
 * em vez de citar posições fixas.
 */

const AQUI = dirname(fileURLToPath(import.meta.url))
const PASTA = join(AQUI, '..', '..', 'packages', 'content', 'data', 'puzzles')
const TELAS = join(AQUI, '..', 'test-results', 'telas')

export interface QuebraCabeca {
  id: string
  fen: string
  lastMove: string
  solution: string[]
  rating: number
  goal: { type: 'mate'; moves: number } | null
  themes: string[]
  source: string
  sourceUrl: string
  license: string
}

const TODOS = new Map<string, QuebraCabeca>(
  readdirSync(PASTA)
    .filter((nome) => nome.endsWith('.json'))
    .flatMap((nome) => JSON.parse(readFileSync(join(PASTA, nome), 'utf8')) as QuebraCabeca[])
    .map((item) => [item.id, item]),
)

export function quebraCabecas(): QuebraCabeca[] {
  return [...TODOS.values()]
}

/** As peças de um FEN, por casa: `{ e1: 'wk', e8: 'bk', ... }`, como o tabuleiro as desenha. */
export function pecasDoFen(fen: string): Record<string, string> {
  const pecas: Record<string, string> = {}
  const fileiras = (fen.split(' ')[0] as string).split('/')
  fileiras.forEach((fileira, indice) => {
    let coluna = 0
    for (const letra of fileira) {
      if (/\d/.test(letra)) {
        coluna += Number(letra)
        continue
      }
      const casa = `${'abcdefgh'.charAt(coluna)}${8 - indice}`
      pecas[casa] = `${letra === letra.toUpperCase() ? 'w' : 'b'}${letra.toLowerCase()}`
      coluna++
    }
  })
  return pecas
}

/** As peças que o tabuleiro da tela está desenhando, por casa. */
export async function pecasNaTela(page: Page): Promise<Record<string, string>> {
  const pares = await page
    .locator('[data-p]')
    .evaluateAll((nos) => nos.map((no) => [no.getAttribute('data-p'), no.getAttribute('data-piece')] as const))
  return Object.fromEntries(pares)
}

export function vezDe(puzzle: QuebraCabeca): 'Brancas jogam' | 'Pretas jogam' {
  return puzzle.fen.split(' ')[1] === 'b' ? 'Pretas jogam' : 'Brancas jogam'
}

/** O quebra-cabeça que está na tela, com a solução do conteúdo. */
export async function atual(page: Page): Promise<QuebraCabeca> {
  const id = await page.getByTestId('puzzle').getAttribute('data-puzzle-id')
  const puzzle = id === null ? undefined : TODOS.get(id)
  if (!puzzle) throw new Error(`a tela mostra o quebra-cabeça "${id}", que não está no conteúdo`)
  return puzzle
}

export async function abrir(page: Page): Promise<QuebraCabeca> {
  await page.goto('/app/quebra-cabecas')
  await expect(page.getByRole('grid')).toBeVisible()
  return atual(page)
}

export function rating(page: Page): Promise<number> {
  return page
    .getByTestId('puzzle-rating')
    .innerText()
    .then((texto) => Number(texto))
}

/** Aperta "Próximo" e espera outro quebra-cabeça aparecer. */
export async function proximo(page: Page, anterior: QuebraCabeca): Promise<QuebraCabeca> {
  await page.getByRole('button', { name: 'Próximo' }).click()
  await expect(page.locator(`[data-testid="puzzle"]:not([data-puzzle-id="${anterior.id}"])`)).toBeVisible()
  return atual(page)
}

/** Pula quebra-cabeças até a tela mostrar um que sirva ao teste. */
export async function irAte(
  page: Page,
  serve: (puzzle: QuebraCabeca) => boolean,
  descricao: string,
): Promise<QuebraCabeca> {
  let puzzle = await atual(page)
  for (let tentativa = 0; tentativa < 40; tentativa++) {
    if (serve(puzzle)) return puzzle
    puzzle = await proximo(page, puzzle)
  }
  throw new Error(`em 40 quebra-cabeças não apareceu um ${descricao}`)
}

/** Joga a solução inteira, esperando a resposta do adversário entre um lance e outro. */
export async function resolver(page: Page, puzzle: QuebraCabeca): Promise<void> {
  const tela = page.locator(`[data-testid="puzzle"][data-puzzle-id="${puzzle.id}"]`)
  for (let lance = 0; lance < puzzle.solution.length; lance += 2) {
    await expect(tela).toHaveAttribute('data-ply', String(lance))
    await expect(tela).toHaveAttribute('data-phase', 'your_turn')
    await jogar(page, puzzle.solution[lance] as string)
  }
  await expect(page.getByTestId('puzzle-delta')).toBeVisible()
}

/** O ganho de rating de um acerto limpo (design, DA-01): Elo com K 24, no mínimo 1. */
export function ganhoEsperado(ratingDaPessoa: number, ratingDoQuebraCabeca: number): number {
  const esperado = 1 / (1 + 10 ** ((ratingDoQuebraCabeca - ratingDaPessoa) / 400))
  return Math.max(1, Math.round(24 * (1 - esperado)))
}

/**
 * Guarda uma captura da tela em `e2e/test-results/telas/`, para a conferência contra o protótipo.
 * É o que cabe na janela, como o protótipo desenha; as animações de entrada vão direto para o fim.
 */
export async function capturar(page: Page, testInfo: TestInfo, nome: string): Promise<void> {
  mkdirSync(TELAS, { recursive: true })
  await page.screenshot({ path: join(TELAS, `s03-${nome}-${testInfo.project.name}.png`), animations: 'disabled' })
}
