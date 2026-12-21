import type { Locator, Page } from '@playwright/test'

/**
 * Gestos no tabuleiro do kit (`apps/web/src/ui/Board`): uma grade de casas
 * com `data-sq`, por cima do desenho; cada peça desenhada tem `data-p` (a
 * casa) e `data-piece` (`wn`, `bp`...).
 */

const PROMOCAO: Record<string, string> = { q: 'Dama', r: 'Torre', b: 'Bispo', n: 'Cavalo' }

export function casa(page: Page, nome: string): Locator {
  return page.locator(`[role="grid"] [data-sq="${nome}"]`)
}

/** A peça desenhada na casa (`wn`, `bp`...), ou `null` se a casa está vazia. */
export async function pecaEm(page: Page, nome: string): Promise<string | null> {
  const peca = page.locator(`[data-p="${nome}"]`)
  return (await peca.count()) === 0 ? null : peca.first().getAttribute('data-piece')
}

/** Joga um lance UCI (`g1f3`, `e7e8q`) tocando na origem e no destino; na promoção, escolhe a peça. */
export async function jogar(page: Page, uci: string): Promise<void> {
  await casa(page, uci.slice(0, 2)).click()
  await casa(page, uci.slice(2, 4)).click()
  const promocao = PROMOCAO[uci.charAt(4)]
  if (promocao) await page.getByRole('button', { name: promocao, exact: true }).click()
}

const COLUNAS = 'abcdefgh'

/**
 * Joga um lance UCI só com o teclado: foco na origem, Enter, setas até o
 * destino, Enter. Vale para tabuleiro com as brancas embaixo.
 */
export async function jogarPeloTeclado(page: Page, uci: string): Promise<void> {
  const de = uci.slice(0, 2)
  const para = uci.slice(2, 4)
  await casa(page, de).focus()
  await page.keyboard.press('Enter')
  const colunas = COLUNAS.indexOf(para.charAt(0)) - COLUNAS.indexOf(de.charAt(0))
  const fileiras = Number(para.charAt(1)) - Number(de.charAt(1))
  for (let i = 0; i < Math.abs(colunas); i++) await page.keyboard.press(colunas > 0 ? 'ArrowRight' : 'ArrowLeft')
  for (let i = 0; i < Math.abs(fileiras); i++) await page.keyboard.press(fileiras > 0 ? 'ArrowUp' : 'ArrowDown')
  await page.keyboard.press('Enter')
  const promocao = PROMOCAO[uci.charAt(4)]
  if (promocao) await page.getByRole('button', { name: promocao, exact: true }).press('Enter')
}

/** Digita um lance no campo "Digite o lance" e envia. */
export async function digitarLance(page: Page, texto: string): Promise<void> {
  const campo = page.getByLabel('Digite o lance')
  await campo.fill(texto)
  await campo.press('Enter')
}

/**
 * Faz um lance que não é o esperado: toca na origem do lance certo e depois
 * num destino legal diferente, se a peça tiver outro; senão, numa casa aonde
 * ela não chega. Devolve a casa de origem.
 */
export async function jogarOutroLance(page: Page, esperado: string): Promise<string> {
  const de = esperado.slice(0, 2)
  const para = esperado.slice(2, 4)
  await casa(page, de).click()
  const destinos = await page
    .locator('[data-dest]')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-dest')))
  const outro = destinos.find((destino) => destino !== null && destino !== para)
  if (outro) {
    await casa(page, outro).click()
    return de
  }
  // Nenhum outro destino legal: uma casa vazia e fora do alcance serve.
  for (const coluna of COLUNAS) {
    for (const fileira of ['4', '5', '3', '6']) {
      const alvo = `${coluna}${fileira}`
      if (alvo === de || alvo === para || destinos.includes(alvo)) continue
      if ((await pecaEm(page, alvo)) !== null) continue
      await casa(page, alvo).click()
      return de
    }
  }
  throw new Error(`não achei um lance diferente de ${esperado}`)
}
