import { expect, test } from '../support/fixtures'
import { ficarOffline } from '../support/offline'
import { prontoParaOffline } from './s07-apoio'

test('RGM-08 sem rede o roteiro já aberto abre e aceita marcar meta', async ({ page, context }) => {
  await page.goto('/app/roadmap')
  await expect(page.getByTestId('roadmap-where')).toBeVisible()
  await prontoParaOffline(page, ['/v1/content/roadmap', '/v1/content/trail'])
  await ficarOffline(context)

  await page.reload()
  await expect(page.getByTestId('roadmap-where')).toHaveText('Fase 1 de 8 · Primeiros passos')
  const meta = page.getByRole('checkbox', { name: /sem deixar peça de graça/ })
  // a caixa só marca depois de o evento ser gravado
  await meta.click()
  await expect(meta).toBeChecked()
  await page.reload()
  await expect(meta).toBeChecked()
})
