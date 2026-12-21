import { expect, test } from '../support/fixtures'
import { ficarOffline, voltarOnline } from '../support/offline'
import { abrir, atual, capturar, proximo, resolver } from './s03-apoio'

// S3 sem rede: o lote de 20 baixado continua valendo, e sem lote a tela diz o porquê (Q-D, MAS-08).
// A página não é recarregada: o service worker é do S7.

const FRASE_DO_VAZIO = 'Sem internet e sem quebra-cabeças baixados, conecte-se para baixar 20.'

test.describe('S3: quebra-cabeças sem rede', () => {
  test('MAS-08 sem quebra-cabeças baixados e sem rede, a tela mostra o Pip, o porquê e um botão', async ({
    page,
    context,
  }, testInfo) => {
    await page.goto('/app')
    await expect(page.getByTestId('streak-count')).toBeVisible()
    await ficarOffline(context)

    await page.getByRole('link', { name: 'Quebra-cabeças', exact: true }).click()
    await expect(page).toHaveURL(/\/app\/quebra-cabecas$/)
    const frase = page.getByRole('status').filter({ hasText: FRASE_DO_VAZIO })
    await expect(frase).toBeVisible()
    await expect(page.locator('.empty [data-pip] svg')).toHaveAttribute('aria-hidden', 'true')
    await expect(page.locator('.empty').getByRole('button')).toHaveCount(1)
    await expect(page.getByRole('grid')).toHaveCount(0)
    await capturar(page, testInfo, 'vazio-offline')

    // ainda sem rede, tentar de novo mantém a explicação
    await page.getByRole('button', { name: 'Tentar de novo' }).click()
    await expect(frase).toBeVisible()

    // com a rede de volta, o botão baixa o lote e o quebra-cabeça aparece
    await voltarOnline(context)
    await page.getByRole('button', { name: 'Tentar de novo' }).click()
    await expect(page.getByRole('grid')).toBeVisible()
    await expect(page.getByText(FRASE_DO_VAZIO)).toHaveCount(0)
  })

  test('PUZ-05 o lote baixado fica no aparelho: sem rede a pessoa resolve e segue para o próximo', async ({
    page,
    context,
  }) => {
    const baixados: number[] = []
    page.on('response', (response) => {
      if (response.url().includes('/v1/puzzles/next')) baixados.push(response.status())
    })
    const primeiro = await abrir(page)
    expect(baixados).toEqual([200])

    await ficarOffline(context)
    await resolver(page, primeiro)
    await expect(page.getByTestId('puzzle-delta')).toHaveText(/^\+\d+$/)

    const segundo = await proximo(page, primeiro)
    expect(segundo.id).not.toBe(primeiro.id)
    await resolver(page, segundo)
    const terceiro = await proximo(page, segundo)
    expect([primeiro.id, segundo.id]).not.toContain(terceiro.id)
    expect((await atual(page)).id).toBe(terceiro.id)

    // nada disso foi buscado na rede
    expect(baixados).toEqual([200])
    await expect(page.getByTestId('puzzle-recents').locator('.les')).toHaveCount(2)
  })
})
