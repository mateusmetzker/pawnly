import { expect, test } from '../support/fixtures'

// S12: o roteiro até Grande Mestre, contra a stack inteira.

const PECAS = /sem deixar peça de graça/

test('RGM-07 RGM-06 do Início ao roteiro: a meta marcada e o rating continuam depois de recarregar', async ({
  page,
}) => {
  await page.goto('/app')
  await page.getByRole('link', { name: /Caminho até Grande Mestre.*Fase 1 de 8/ }).click()
  await expect(page.getByTestId('roadmap-where')).toHaveText('Fase 1 de 8 · Primeiros passos')

  // a caixa só marca depois de o evento ser gravado: clica e espera, em vez de `check()`
  await page.getByRole('checkbox', { name: PECAS }).click()
  await expect(page.getByRole('checkbox', { name: PECAS })).toBeChecked()
  await page.getByRole('textbox', { name: 'Seu rating FIDE ou de clube' }).fill('1650')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByTestId('roadmap-where')).toHaveText('Fase 4 de 8 · Rumo aos 2000')

  await page.reload()
  await expect(page.getByTestId('roadmap-where')).toHaveText('Fase 4 de 8 · Rumo aos 2000')
  await page.getByTestId('roadmap-phase-primeiros-passos').locator('summary').click()
  await expect(page.getByRole('checkbox', { name: PECAS })).toBeChecked()

  // o atalho da fase leva à área do Pawnly que ela cobre
  await page.getByTestId('roadmap-phase-primeiros-passos').getByRole('link', { name: 'Lições' }).click()
  await expect(page).toHaveURL(/\/app\/trilha$/)
})
