import { expect, test } from '../support/fixtures'

// S1: tema claro e escuro (UI-02) e o Pip (MAS-10, MAS-11, MAS-13) no navegador de verdade.

const CHAO = { light: '#f7f1e5', dark: '#17111c' } as const
const FRASE_DOS_AJUSTES = 'Oi, eu sou o Pip! Com ou sem o meu desenho, as dicas chegam do mesmo jeito.'
const FRASE_DO_INICIO = 'Que bom ver você por aqui! A primeira lição leva uns 3 minutos.'

test.describe('S1: tema e Pip', () => {
  test('UI-02 o tema segue o sistema, a pessoa troca nos ajustes e a escolha é lembrada', async ({
    page,
    colorScheme,
  }) => {
    const doSistema = colorScheme === 'dark' ? 'dark' : 'light'
    const oOutro = doSistema === 'dark' ? 'light' : 'dark'
    const botao = { light: 'Claro', dark: 'Escuro' } as const
    const chao = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg').trim())
    const html = page.locator('html')

    await page.goto('/app/ajustes')
    await expect(page.getByRole('button', { name: 'Automático' })).toHaveAttribute('aria-pressed', 'true')
    expect(await html.getAttribute('data-theme')).toBeNull()
    expect(await chao()).toBe(CHAO[doSistema])

    await page.getByRole('button', { name: botao[oOutro] }).click()
    await expect(html).toHaveAttribute('data-theme', oOutro)
    expect(await chao()).toBe(CHAO[oOutro])

    // a escolha vale na próxima abertura, mesmo com o sistema no outro tema
    await page.reload()
    await expect(page.getByRole('button', { name: botao[oOutro] })).toHaveAttribute('aria-pressed', 'true')
    await expect(html).toHaveAttribute('data-theme', oOutro)
    expect(await chao()).toBe(CHAO[oOutro])

    await page.getByRole('button', { name: 'Automático' }).click()
    expect(await html.getAttribute('data-theme')).toBeNull()
    expect(await chao()).toBe(CHAO[doSistema])
  })

  test('MAS-10 o desenho do Pip é decorativo e a frase dele está na página como status', async ({ page }) => {
    await page.goto('/app')
    const balao = page.getByRole('status').filter({ hasText: FRASE_DO_INICIO })
    await expect(balao).toBeVisible()
    const desenhos = page.locator('svg.pip')
    await expect(desenhos.first()).toBeVisible()
    for (const desenho of await desenhos.all()) await expect(desenho).toHaveAttribute('aria-hidden', 'true')
  })

  test('MAS-13 desligar "Mostrar o Pip" esconde o desenho e mantém as frases em texto', async ({ page }) => {
    await page.goto('/app/ajustes')
    await expect(page.locator('svg.pip').first()).toBeVisible()

    const chave = page.getByRole('switch', { name: /Mostrar o Pip/ })
    await expect(chave).toBeChecked()
    await chave.click()
    await expect(chave).not.toBeChecked()
    await expect(page.locator('svg.pip')).toHaveCount(0)
    await expect(page.getByText(FRASE_DOS_AJUSTES)).toBeVisible()

    // vale nas outras telas e na próxima abertura
    await page.goto('/app')
    await expect(page.getByText(FRASE_DO_INICIO)).toBeVisible()
    await expect(page.locator('svg.pip')).toHaveCount(0)
  })

  test('MAS-11 o Pip respira devagar, e fica parado para quem prefere menos movimento', async ({ page }) => {
    const animacao = () =>
      page.evaluate(() => {
        const corpo = document.querySelector('svg.pip .pip-b')
        return corpo ? getComputedStyle(corpo).animationName : 'sem Pip'
      })

    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('/app')
    await expect(page.locator('svg.pip').first()).toBeVisible()
    expect(await animacao()).toBe('pip-breathe')

    await page.emulateMedia({ reducedMotion: 'reduce' })
    expect(await animacao()).toBe('none')
  })
})
