import { type Licao, licoesNaOrdem } from '../support/conteudo'
import { expect, test } from '../support/fixtures'
import { ficarOffline } from '../support/offline'
import { jogar } from '../support/tabuleiro'
import { comecarPartida, esperarLances, jogarLanceLegal, textoDosLances } from './s05-apoio'
import { aviso, prontoParaOffline } from './s07-apoio'

// S7: sem rede, a lição já aberta e a partida contra o computador (PWA-03), e só o que precisa da
// rede fica desligado (PWA-04). Nenhum motor roteirizado aqui: quem joga é o Stockfish em WASM,
// saído do que o service worker guardou.

const primeira = licoesNaOrdem()[0] as Licao

function contador(indice: number): string {
  return `Passo ${indice + 1} de ${primeira.steps.length}`
}

test.describe('S7: jogar e estudar sem rede', () => {
  test('PWA-03 sem rede, a lição já aberta e a partida contra o computador funcionam, mesmo para quem nunca jogou', async ({
    page,
    context,
    diario,
  }) => {
    // com rede, a pessoa só abre uma lição: a tela de jogar nunca foi vista neste aparelho
    await page.goto(`/app/licao/${primeira.id}`)
    await expect(page.getByTestId('lesson-step')).toHaveText(contador(0))
    await prontoParaOffline(page, ['/v1/content/trail', `/v1/content/lessons/${primeira.id}`])
    await ficarOffline(context)

    await page.reload()
    await expect(aviso(page)).toBeVisible()
    await jogar(page, primeira.steps[0]?.expected[0] as string)
    await expect(page.getByTestId('lesson-step')).toHaveText(contador(1))

    await comecarPartida(page, { nivel: 1 })
    expect(await page.evaluate(() => localStorage.getItem('pawnly-engine'))).toBeNull()
    await expect(aviso(page)).toBeVisible()
    await jogarLanceLegal(page, ['e2e4'])
    await esperarLances(page, 2)
    await expect(page.getByTestId('game-turn')).toHaveText('Sua vez')
    await jogarLanceLegal(page, ['g1f3', 'd2d3'])
    await esperarLances(page, 4)

    // a dica também sai do motor no aparelho
    await page.getByRole('button', { name: 'Dica' }).click()
    await expect(page.locator('[data-hl]')).toHaveCount(2)

    // reabrir sem rede retoma a partida, e o computador continua respondendo
    const antes = await textoDosLances(page)
    await page.reload()
    await esperarLances(page, 4)
    expect(await textoDosLances(page)).toBe(antes)
    await jogarLanceLegal(page, ['b1c3', 'h2h3'])
    await esperarLances(page, 6)
    await expect(page.getByText('O computador não respondeu')).toHaveCount(0)

    // terminar conta o dia no aparelho
    await page.getByRole('button', { name: 'Desistir' }).click()
    await page.getByRole('button', { name: 'Sim', exact: true }).click()
    await expect(page.getByTestId('game-streak')).toHaveText('1 dia seguido')
    expect(diario.errosDePagina).toEqual([])
  })

  test('PWA-04 sem rede, entrar na conta fica desligado e diz por quê, e a partida segue ligada', async ({
    page,
    context,
  }) => {
    await page.goto('/app')
    await prontoParaOffline(page)
    await ficarOffline(context)

    await page.goto('/app/entrar')
    await expect(aviso(page)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeDisabled()

    await comecarPartida(page)
    await expect(page.getByRole('button', { name: 'Dica' })).toBeEnabled()
    await expect(page.getByLabel('Digite o lance')).toBeEnabled()
    await expect(page.getByRole('button', { name: 'Desistir' })).toBeEnabled()
  })
})
