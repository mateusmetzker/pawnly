import { type Licao, licoesNaOrdem } from '../support/conteudo'
import { expect, test } from '../support/fixtures'
import { jogar, jogarOutroLance } from '../support/tabuleiro'

// S11: a aula animada da primeira lição. O Pip fala (com o áudio do build, quando existe, ou só
// pela legenda), acende o tabuleiro e responde ao lance.
const primeira = licoesNaOrdem()[0] as Licao

test.describe('S11: aula animada', () => {
  test('AUL-15 o Pip explica com legenda e tabuleiro aceso, pula, silencia e comenta o erro e o acerto', async ({
    page,
    diario,
  }) => {
    await page.goto(`/app/licao/${primeira.id}`)
    const legenda = page.getByTestId('aula-legenda')
    const palco = page.locator('.aula-palco')
    await expect(legenda).toContainText('Eu sou o Pip')
    await expect(palco.locator('.aula-pipw')).toBeVisible()
    await expect(palco.locator('.aula-casa').first()).toBeAttached({ timeout: 15_000 })

    // mudo fica guardado, e a legenda continua
    await page.getByRole('button', { name: 'Mudo' }).click()
    await expect(page.getByRole('button', { name: 'Com som' })).toHaveAttribute('aria-pressed', 'true')
    await page.reload()
    await expect(page.getByRole('button', { name: 'Com som' })).toBeVisible()

    // pular três falas leva à vez da pessoa
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Pular' }).click()
    await expect(legenda).toContainText('Agora é você')

    const passo = primeira.steps[0] as Licao['steps'][number]
    await jogarOutroLance(page, passo.expected[0] as string)
    await expect(page.getByRole('status').filter({ hasText: 'Quase!' })).toBeVisible()
    await jogar(page, passo.expected[0] as string)
    await expect(page.getByRole('status').filter({ hasText: 'Isso!' })).toBeVisible()
    await expect(page.getByTestId('lesson-step')).toContainText('Passo 2')
    expect(diario.errosDePagina).toEqual([])
    expect(diario.violacoesCsp).toEqual([])
  })
})
