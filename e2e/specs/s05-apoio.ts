import type { Locator, Page } from '@playwright/test'
import { expect } from '../support/fixtures'
import { casa, jogar } from '../support/tabuleiro'

/**
 * Apoio das specs da partida contra o computador (S5).
 *
 * A imagem do e2e aceita a chave `pawnly-engine` do `localStorage`: com ela o
 * Stockfish é trocado por um motor que responde o que o roteiro manda
 * (`apps/web/src/lib/engine/scripted.ts`). Sem a chave, vale o Stockfish.
 */

export interface Roteiro {
  /** O lance da CPU em cada lance dela na partida, em UCI. Passando do fim, vale o último. */
  moves?: string[]
  /** A dica para cada lance da pessoa. */
  hints?: string[]
  /** O defeito de cada motor criado na página, na ordem: `load`, `silent` ou `crash`. */
  failures?: ('load' | 'silent' | 'crash')[]
  delayMs?: number
}

/** Troca o Stockfish pelo motor roteirizado nesta página, antes de o app carregar. */
export async function usarMotorRoteirizado(page: Page, roteiro: Roteiro): Promise<void> {
  await page.addInitScript((valor) => localStorage.setItem('pawnly-engine', valor), JSON.stringify(roteiro))
}

export interface Escolha {
  cor?: 'Brancas' | 'Pretas' | 'Aleatório'
  nivel?: number
}

/** Os ratings dos 8 adversários, na ordem. */
const ROTULOS = ['~800', '~1100', '~1350', '~1500', '~1700', '~2000', '~2500', '3000+']

/** Do vazio até a partida: abre a tela, escolhe cor e nível e começa. */
export async function comecarPartida(page: Page, { cor = 'Brancas', nivel = 1 }: Escolha = {}): Promise<void> {
  await page.goto('/app/jogar')
  await page.getByRole('button', { name: 'Jogar contra o computador' }).click()
  await page.getByRole('button', { name: cor, exact: true }).click()
  await page.getByRole('button', { name: `Rating ${ROTULOS[nivel - 1]}` }).click()
  await page.getByRole('button', { name: 'Começar a partida' }).click()
  await expect(page.getByRole('grid')).toBeVisible()
}

/** A lista de lances da partida; `data-plies` diz quantos meios-lances ela tem. */
export function lances(page: Page): Locator {
  return page.getByTestId('game-moves')
}

export async function esperarLances(page: Page, quantos: number): Promise<void> {
  await expect(lances(page)).toHaveAttribute('data-plies', String(quantos))
}

/** O texto da lista de lances, como a pessoa lê: `1. e4 e5 2. Cf3`. */
export async function textoDosLances(page: Page): Promise<string> {
  return ((await lances(page).textContent()) ?? '').replace(/\s+/g, ' ').trim()
}

/**
 * Joga os lances da pessoa (de brancas) e espera, depois de cada um, a
 * resposta da CPU entrar na lista. `linha` é a partida inteira em UCI, com os
 * lances dos dois lados; os da CPU vêm do roteiro do motor.
 */
export async function jogarLinha(page: Page, linha: string[]): Promise<void> {
  const antes = Number(await lances(page).getAttribute('data-plies'))
  for (const [indice, uci] of linha.entries()) {
    if (indice % 2 === 0) await jogar(page, uci)
    else await esperarLances(page, antes + indice + 1)
  }
}

/** Os lances do lado que a pessoa não joga: o roteiro da CPU para uma partida inteira. */
export function lancesDaCpu(linha: string[]): string[] {
  return linha.filter((_, indice) => indice % 2 === 1)
}

/** Mate do pastor: as brancas dão mate no quarto lance. */
export const MATE_DO_PASTOR = ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7']

interface Medida {
  gesto: number
  mudou: number
}

/**
 * Começa a medir, dentro da página, o tempo entre o último clique (o lance da
 * pessoa) e o instante em que a lista chega a `quantos` meios-lances (a
 * resposta da CPU desenhada). O relógio do runner não entra na conta.
 */
export async function medirResposta(page: Page, quantos: number): Promise<void> {
  await page.evaluate((alvo) => {
    const medida: Medida = { gesto: 0, mudou: 0 }
    ;(window as unknown as { __pawnlyResposta: Medida }).__pawnlyResposta = medida
    document.addEventListener(
      'click',
      () => {
        if (medida.mudou === 0) medida.gesto = performance.now()
      },
      { capture: true },
    )
    const conferir = () => {
      const lista = document.querySelector('[data-testid="game-moves"]')
      if (medida.mudou === 0 && Number(lista?.getAttribute('data-plies')) >= alvo) medida.mudou = performance.now()
    }
    new MutationObserver(conferir).observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-plies'],
    })
  }, quantos)
}

/** Espera a resposta medida e devolve os milissegundos entre o lance da pessoa e ela. */
export async function tempoDaResposta(page: Page): Promise<number> {
  const handle = await page.waitForFunction(() => {
    const medida = (window as unknown as { __pawnlyResposta?: Medida }).__pawnlyResposta
    return medida && medida.mudou > 0 ? medida.mudou - medida.gesto : false
  })
  return (await handle.jsonValue()) as number
}

/** Os destinos que o tabuleiro mostra para a peça escolhida agora. */
async function destinosMostrados(page: Page): Promise<string[]> {
  return page.locator('[data-dest]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-dest') ?? ''))
}

async function tocarDestino(page: Page, destino: string): Promise<void> {
  await casa(page, destino).click()
  // promoção: fica com a dama
  const dama = page.getByRole('button', { name: 'Dama', exact: true })
  if (await dama.isVisible()) await dama.click()
}

/**
 * Joga um lance legal da pessoa contra o motor de verdade, que não tem
 * roteiro: o primeiro dos `preferidos` (em UCI) que for legal na posição ou,
 * se nenhum for, o primeiro lance de qualquer peça dela. Devolve o lance.
 */
export async function jogarLanceLegal(page: Page, preferidos: string[] = []): Promise<string> {
  for (const uci of preferidos) {
    const origem = uci.slice(0, 2)
    const destino = uci.slice(2, 4)
    if (((await page.locator(`[role="grid"] [data-sq="${origem}"].mv`).count()) ?? 0) === 0) continue
    await casa(page, origem).click()
    if ((await destinosMostrados(page)).includes(destino)) {
      await tocarDestino(page, destino)
      return uci
    }
    // esse não é legal agora: solta a peça e tenta o próximo
    await casa(page, origem).click()
  }
  const origens = await page
    .locator('[role="grid"] .bsq.mv')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-sq') ?? ''))
  for (const origem of origens) {
    await casa(page, origem).click()
    const destino = (await destinosMostrados(page))[0]
    if (destino) {
      await tocarDestino(page, destino)
      return `${origem}${destino}`
    }
    await casa(page, origem).click()
  }
  throw new Error('nenhuma peça da pessoa tem lance legal')
}
