import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Page } from '@playwright/test'
import { expect, test } from '../support/fixtures'
import { enderecoDe, rotasPresentes } from '../support/rotas'
import { comecarPartida, usarMotorRoteirizado } from './s05-apoio'

// S10: a matriz do design system (design, "Matriz"). Roda nos quatro projetos: tokens e fonte,
// nenhum texto em ciano sobre fundo claro, nenhum erro no console, e uma captura de cada tela em
// `e2e/test-results/telas/` para a conferência contra o protótipo.

const TELAS = join(dirname(fileURLToPath(import.meta.url)), '..', 'test-results', 'telas')
const CIANO = 'rgb(59, 166, 241)'

async function assentar(page: Page): Promise<void> {
  await expect(page.locator('#root :is(h1, h2, [role="grid"])').first()).toBeAttached()
  await page.waitForLoadState('networkidle')
  await expect(page.locator('.load')).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
}

/** O que a tela tem fora do design system. Lista vazia é o que se quer. */
async function foraDoDesign(page: Page, escuro: boolean): Promise<string[]> {
  return page.evaluate(
    ({ ciano, escuro }) => {
      const achados: string[] = []
      const raiz = getComputedStyle(document.documentElement)
      const chao = raiz.getPropertyValue('--bg').trim()
      const chaoEsperado = escuro ? '#0c0a09' : '#fafaf9'
      if (chao !== chaoEsperado) achados.push(`chão ${chao}, esperado ${chaoEsperado}`)
      if (raiz.getPropertyValue('--cy').trim() !== '#3ba6f1') achados.push('token --cy diferente')
      if (!document.fonts.check('16px Inter')) achados.push('a fonte Inter não carregou')
      if (![...document.fonts].some((f) => f.family.includes('Inter') && f.status === 'loaded')) {
        achados.push('nenhuma face da Inter carregada')
      }

      const rgba = (cor: string): number[] => (cor.match(/[\d.]+/g) ?? []).map(Number)
      /** O fundo que se vê atrás do elemento: as camadas dos ancestrais, compostas sobre o chão. */
      const fundo = (node: Element): number[] => {
        const camadas: number[][] = []
        for (let atual: Element | null = node; atual; atual = atual.parentElement) {
          const [r = 0, g = 0, b = 0, a = 1] = rgba(getComputedStyle(atual).backgroundColor)
          if (a > 0) camadas.push([r, g, b, a])
          if (a === 1) break
        }
        let cor = escuro ? [12, 10, 9] : [250, 250, 249]
        for (const [r = 0, g = 0, b = 0, a = 1] of camadas.reverse()) {
          cor = [r, g, b].map((canal, i) => canal * a + (cor[i] as number) * (1 - a))
        }
        return cor
      }
      const claro = ([r = 0, g = 0, b = 0]: number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b > 140

      for (const node of document.querySelectorAll<HTMLElement | SVGElement>('#root *')) {
        if (node.closest('[aria-hidden="true"]')) continue
        const temTexto = [...node.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim())
        if (!temTexto || !node.checkVisibility({ checkVisibilityCSS: true })) continue
        const estilo = getComputedStyle(node)
        const nome = `${node.tagName.toLowerCase()}.${node.getAttribute('class') ?? ''} "${node.textContent?.trim().slice(0, 30)}"`
        if (!estilo.fontFamily.replace(/"/g, '').startsWith('Inter')) {
          achados.push(`fonte ${estilo.fontFamily} em ${nome}`)
        }
        const cor = node instanceof SVGElement ? estilo.fill : estilo.color
        if (cor === ciano && claro(fundo(node))) achados.push(`ciano sobre fundo claro em ${nome}`)
      }

      // botões com o raio do design (0,8 em); os de saída de /licencas e /privacidade (`.docout`)
      // são linhas de duas alturas com o rótulo quebrado
      for (const botao of document.querySelectorAll<HTMLElement>('#root .pbtn:not(.docout .pbtn)')) {
        if (!botao.checkVisibility()) continue
        const raio = Number.parseFloat(getComputedStyle(botao).borderTopLeftRadius)
        const esperado = 0.8 * Number.parseFloat(getComputedStyle(botao).fontSize)
        if (Math.abs(raio - esperado) > 0.5) achados.push(`botão fora do raio do design (${raio}px)`)
      }
      return [...new Set(achados)]
    },
    { ciano: CIANO, escuro },
  )
}

async function capturar(page: Page, projeto: string, nome: string): Promise<void> {
  mkdirSync(TELAS, { recursive: true })
  const arquivo = nome.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'apresentacao'
  await page.screenshot({
    path: join(TELAS, `s10-${arquivo}-${projeto}.png`),
    fullPage: true,
    animations: 'disabled',
  })
}

test.describe('S10: matriz do design system', () => {
  test('UI-01 todas as telas seguem o design system, sem ciano como texto em fundo claro e sem erro no console', async ({
    page,
    diario,
  }, info) => {
    test.setTimeout(300_000)
    const escuro = info.project.use.colorScheme === 'dark'
    const achados: string[] = []
    const medir = async (onde: string) => {
      for (const achado of await foraDoDesign(page, escuro)) achados.push(`${onde}: ${achado}`)
      await capturar(page, info.project.name, onde)
    }
    await usarMotorRoteirizado(page, { moves: ['e7e5'], hints: ['g1f3'] })
    for (const rota of rotasPresentes()) {
      const endereco = enderecoDe(rota)
      await page.goto(endereco)
      await assentar(page)
      await medir(endereco)
    }
    await comecarPartida(page)
    await medir('/app/jogar-partida')

    expect(achados).toEqual([])
    expect(diario.errosDePagina).toEqual([])
    expect(diario.errosDeConsole).toEqual([])
    expect(diario.violacoesCsp).toEqual([])
  })

  // a pílula corta o que passa dela sem a página rolar, então a matriz do S8 não enxerga
  test('UI-06 em 320 px o botão do topo cabe inteiro na pílula de navegação das páginas soltas', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 })
    for (const endereco of ['/', '/privacidade', '/licencas']) {
      await page.goto(endereco)
      await assentar(page)
      const sobra = await page.locator('.lp .nav').evaluate((nav) => {
        const limite = nav.getBoundingClientRect().right
        return Math.max(...[...nav.querySelectorAll('a, button')].map((n) => n.getBoundingClientRect().right - limite))
      })
      expect(sobra, endereco).toBeLessThanOrEqual(0)
    }
  })
})
