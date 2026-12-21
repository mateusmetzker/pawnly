import type { Locator, Page } from '@playwright/test'
import { expect } from '../support/fixtures'

/** Apoio das specs sem rede do S7. */

export const AVISO = 'Offline. O que já foi baixado continua funcionando.'

export function aviso(page: Page): Locator {
  return page.getByRole('status').filter({ hasText: AVISO })
}

/**
 * Espera o app ficar pronto para o offline: o service worker instalado (com o pré-cache baixado) e
 * no controle da página, e o conteúdo pedido já guardado no aparelho.
 */
export async function prontoParaOffline(page: Page, conteudo: string[] = []): Promise<void> {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
  for (const caminho of conteudo) {
    await expect
      .poll(
        () => page.evaluate(async (url) => (await caches.match(url)) !== undefined, caminho),
        `${caminho} guardado no aparelho`,
      )
      .toBe(true)
  }
}
