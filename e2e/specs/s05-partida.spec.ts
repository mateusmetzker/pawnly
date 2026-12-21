import { expect, test } from '../support/fixtures'
import { casa, digitarLance, jogar, pecaEm } from '../support/tabuleiro'
import {
  comecarPartida,
  esperarLances,
  jogarLinha,
  lances,
  lancesDaCpu,
  MATE_DO_PASTOR,
  textoDosLances,
  usarMotorRoteirizado,
} from './s05-apoio'

// S5: jogar contra o computador. Aqui o motor é o roteirizado da imagem do e2e; o Stockfish de
// verdade joga em s05-motor-real.spec.ts.

test.describe('S5: partida contra o computador', () => {
  test('MAS-08 sem partida salva, o Pip diz o porquê e oferece jogar a primeira', async ({ page }) => {
    await page.goto('/app/jogar')
    const frase = page
      .getByRole('status')
      .filter({ hasText: 'Nenhuma partida por aqui ainda, vamos jogar a primeira?' })
    await expect(frase).toBeVisible()
    await expect(page.getByText('Nenhuma partida salva')).toBeVisible()
    await expect(page.locator('main [data-pip] svg')).toHaveCount(1)
    await expect(page.locator('main [data-pip] svg')).toHaveAttribute('aria-hidden', 'true')
    await expect(page.getByRole('grid')).toHaveCount(0)

    // uma ação só
    await expect(page.locator('main').getByRole('button')).toHaveCount(1)
    await page.getByRole('button', { name: 'Jogar contra o computador' }).click()
    await expect(page.getByRole('group', { name: 'Sua cor' })).toBeVisible()
  })

  test('PLY-01 a pessoa escolhe a cor e o nível de 1 a 8, e a partida começa assim', async ({ page }) => {
    await usarMotorRoteirizado(page, { moves: ['e2e4'] })
    await page.goto('/app/jogar')
    await page.getByRole('button', { name: 'Jogar contra o computador' }).click()

    const cores = page.getByRole('group', { name: 'Sua cor' }).getByRole('button')
    await expect(cores).toHaveText(['Brancas', 'Pretas', 'Aleatório'])
    const niveis = page.getByRole('group', { name: 'Rating do computador' }).getByRole('button')
    await expect(niveis).toHaveText(['~800', '~1100', '~1350', '~1500', '~1700', '~2000', '~2500', '3000+'])
    await expect(page.getByRole('button', { name: 'Rating ~800' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Rating 3000+' })).toBeVisible()

    await page.getByRole('button', { name: 'Pretas', exact: true }).click()
    await page.getByRole('button', { name: 'Rating ~1500' }).click()
    await page.getByRole('button', { name: 'Começar a partida' }).click()

    // de pretas: o tabuleiro vira e a CPU abre a partida
    await expect(page.locator('.bwrap')).toHaveAttribute('data-orientation', 'black')
    await expect(page.getByTestId('game-subtitle')).toHaveText('Computador ~1500')
    await esperarLances(page, 1)
    expect(await pecaEm(page, 'e4')).toBe('wp')
    await expect(page.getByTestId('game-turn')).toHaveText('Sua vez')
  })

  test('PLY-02 o lance ilegal é recusado: a peça volta e a posição fica igual', async ({ page }) => {
    await usarMotorRoteirizado(page, { moves: ['e7e5'] })
    await comecarPartida(page)

    // peão de e2 direto para e5
    await casa(page, 'e2').click()
    await casa(page, 'e5').click()
    expect(await pecaEm(page, 'e2')).toBe('wp')
    expect(await pecaEm(page, 'e5')).toBeNull()
    await expect(page.getByTestId('game-notice')).toHaveText(
      'Esse lance não é permitido. A peça voltou e a posição continua a mesma.',
    )
    await esperarLances(page, 0)

    // digitado, a mesma coisa: o rei não pode ir à casa do próprio peão
    await digitarLance(page, 'Re2')
    expect(await pecaEm(page, 'e1')).toBe('wk')
    expect(await pecaEm(page, 'e2')).toBe('wp')
    await esperarLances(page, 0)

    // recarregar mostra que nada disso foi guardado
    await page.reload()
    await esperarLances(page, 0)
    expect(await pecaEm(page, 'e2')).toBe('wp')

    // e o lance legal segue valendo
    await jogarLinha(page, ['e2e4', 'e7e5'])
    expect(await textoDosLances(page)).toBe('1. e4 e5')
  })

  test('N1 um lance ilegal vindo do motor não entra no tabuleiro', async ({ page }) => {
    // o motor "responde" com o peão de e7 indo para e4, onde está o peão branco
    await usarMotorRoteirizado(page, { moves: ['e7e4'] })
    await comecarPartida(page)
    await jogar(page, 'e2e4')

    await expect(page.getByText('O computador não respondeu')).toBeVisible()
    expect(await pecaEm(page, 'e7')).toBe('bp')
    expect(await pecaEm(page, 'e4')).toBe('wp')
    expect(await textoDosLances(page)).toBe('1. e4')
  })

  test('PLY-04 jogar uma partida no nível 1 até o fim mostra o resultado e o motivo', async ({ page, diario }) => {
    await usarMotorRoteirizado(page, { moves: lancesDaCpu(MATE_DO_PASTOR) })
    await comecarPartida(page, { nivel: 1 })
    await expect(page.getByTestId('game-subtitle')).toHaveText('Computador ~800')
    await jogarLinha(page, MATE_DO_PASTOR)

    await expect(page.getByTestId('game-result')).toHaveText('Vitória')
    await expect(page.getByTestId('game-reason')).toHaveText('Xeque-mate')
    // a posição final fica na tela e a partida não aceita mais lance
    expect(await pecaEm(page, 'f7')).toBe('wq')
    await casa(page, 'e8').click()
    await casa(page, 'f7').click()
    expect(await pecaEm(page, 'e8')).toBe('bk')
    await expect(page.getByRole('button', { name: 'Desistir' })).toHaveCount(0)

    expect(diario.errosDePagina).toEqual([])
    expect(diario.errosDeConsole).toEqual([])
    expect(diario.violacoesCsp).toEqual([])
  })

  test('PLY-10 ao terminar, a partida conta a atividade do dia e lista os lances em notação algébrica', async ({
    page,
  }) => {
    await usarMotorRoteirizado(page, { moves: lancesDaCpu(MATE_DO_PASTOR) })
    await page.goto('/app')
    await expect(page.getByTestId('streak-count')).toHaveText('0')

    await comecarPartida(page)
    await jogarLinha(page, MATE_DO_PASTOR)
    await expect(page.getByTestId('game-streak')).toHaveText('1 dia seguido')
    expect(await textoDosLances(page)).toBe('1. e4 e5 2. Bc4 Cc6 3. Dh5 Cf6 4. Dxf7#')

    await page.getByRole('link', { name: 'Voltar ao início' }).click()
    await expect(page.getByTestId('streak-count')).toHaveText('1')
    await expect(page.locator('.home-streak').getByText('Meta de hoje cumprida')).toBeVisible()
  })

  test('PLY-05 "Desistir" pede confirmação e, confirmada, encerra a partida como derrota', async ({ page }) => {
    await usarMotorRoteirizado(page, { moves: ['e7e5', 'b8c6'] })
    await comecarPartida(page)
    await jogarLinha(page, ['e2e4', 'e7e5'])

    await page.getByRole('button', { name: 'Desistir' }).click()
    await expect(page.getByText('Desistir desta partida?')).toBeVisible()
    await expect(page.getByTestId('game-result')).toHaveCount(0)

    // "Não" mantém a partida
    await page.getByRole('button', { name: 'Não', exact: true }).click()
    await expect(page.getByText('Desistir desta partida?')).toHaveCount(0)
    await jogarLinha(page, ['g1f3', 'b8c6'])

    await page.getByRole('button', { name: 'Desistir' }).click()
    await page.getByRole('button', { name: 'Sim', exact: true }).click()
    await expect(page.getByTestId('game-result')).toHaveText('Derrota')
    await expect(page.getByTestId('game-reason')).toHaveText('Desistência')
    expect(await textoDosLances(page)).toBe('1. e4 e5 2. Cf3 Cc6')

    // encerrada de vez: ao reabrir, a tela oferece uma partida nova
    await page.reload()
    await expect(page.getByRole('group', { name: 'Sua cor' })).toBeVisible()
    await expect(page.getByRole('grid')).toHaveCount(0)
  })

  test('PLY-06 com "Permitir voltar lance" ligado, "Voltar" desfaz o último par de lances', async ({ page }) => {
    await usarMotorRoteirizado(page, { moves: ['e7e5', 'b8c6'] })
    await comecarPartida(page)
    await jogarLinha(page, ['e2e4', 'e7e5', 'g1f3', 'b8c6'])

    await page.getByRole('button', { name: 'Voltar', exact: true }).click()
    await esperarLances(page, 2)
    expect(await pecaEm(page, 'g1')).toBe('wn')
    expect(await pecaEm(page, 'f3')).toBeNull()
    expect(await pecaEm(page, 'b8')).toBe('bn')
    expect(await pecaEm(page, 'c6')).toBeNull()
    expect(await textoDosLances(page)).toBe('1. e4 e5')
    await expect(page.getByTestId('game-turn')).toHaveText('Sua vez')

    // o que foi desfeito não volta ao recarregar
    await page.reload()
    await esperarLances(page, 2)
    expect(await pecaEm(page, 'g1')).toBe('wn')
  })

  test('PLY-06 com "Permitir voltar lance" desligado nos ajustes, a partida não oferece voltar', async ({ page }) => {
    await usarMotorRoteirizado(page, { moves: ['e7e5'] })
    await page.goto('/app/ajustes')
    const ajuste = page.getByRole('switch', { name: /Permitir voltar lance/ })
    await expect(ajuste).toHaveAttribute('aria-checked', 'true')
    await ajuste.click()
    await expect(ajuste).toHaveAttribute('aria-checked', 'false')

    await comecarPartida(page)
    await jogarLinha(page, ['e2e4', 'e7e5'])
    await expect(page.getByRole('button', { name: 'Dica' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Voltar', exact: true })).toHaveCount(0)
  })

  test('PLY-07 a dica destaca a casa de origem e a de destino do melhor lance do motor', async ({ page }) => {
    await usarMotorRoteirizado(page, { moves: ['e7e5'], hints: ['g1f3'] })
    await comecarPartida(page)
    await expect(page.locator('[data-hl]')).toHaveCount(0)

    await page.getByRole('button', { name: 'Dica' }).click()
    await expect(page.locator('[data-hl="g1"]')).toHaveCount(1)
    await expect(page.locator('[data-hl="f3"]')).toHaveCount(1)
    await expect(page.locator('[data-hl]')).toHaveCount(2)
    await expect(page.getByTestId('game-notice')).toHaveText('Dica: Cavalo de g1 para f3.')
    // a dica aponta, não joga
    expect(await pecaEm(page, 'g1')).toBe('wn')
    await esperarLances(page, 0)

    // e some com o lance seguinte
    await jogarLinha(page, ['e2e4', 'e7e5'])
    await expect(page.locator('[data-hl="g1"]')).toHaveCount(0)
  })

  test('PLY-08 a partida pausada volta na mesma posição ao reabrir a tela e ao recarregar a página', async ({
    page,
  }) => {
    await usarMotorRoteirizado(page, { moves: ['e7e5', 'b8c6', 'g8f6'] })
    await comecarPartida(page, { nivel: 2 })
    await jogarLinha(page, ['e2e4', 'e7e5', 'g1f3', 'b8c6'])

    // sai da tela e volta pelo atalho da tela inicial
    await page.goto('/app')
    await page.getByRole('link', { name: /Jogar contra o computador/ }).click()
    await expect(page).toHaveURL(/\/app\/jogar$/)
    await esperarLances(page, 4)
    expect(await textoDosLances(page)).toBe('1. e4 e5 2. Cf3 Cc6')
    expect(await pecaEm(page, 'f3')).toBe('wn')
    expect(await pecaEm(page, 'c6')).toBe('bn')
    await expect(page.getByTestId('game-subtitle')).toHaveText('Computador ~1100')

    // recarrega a página inteira: a mesma posição, e a vez é da pessoa
    await page.reload()
    await esperarLances(page, 4)
    expect(await pecaEm(page, 'e4')).toBe('wp')
    expect(await pecaEm(page, 'e5')).toBe('bp')
    expect(await pecaEm(page, 'f3')).toBe('wn')
    expect(await pecaEm(page, 'c6')).toBe('bn')
    expect(await pecaEm(page, 'g1')).toBeNull()
    await expect(page.getByTestId('game-turn')).toHaveText('Sua vez')

    // e a partida continua de onde parou
    await jogar(page, 'f1c4')
    await esperarLances(page, 6)
    expect(await textoDosLances(page)).toBe('1. e4 e5 2. Cf3 Cc6 3. Bc4 Cf6')
  })

  test('PLY-09 depois de 15 s sem resposta do motor, a tela avisa, oferece "Tentar de novo" e mantém a posição', async ({
    page,
  }) => {
    // O primeiro motor da página carrega e nunca responde; o segundo, criado pelo "Tentar de novo", responde.
    await usarMotorRoteirizado(page, { moves: ['e7e5'], failures: ['silent'] })
    await page.clock.install()
    await comecarPartida(page)
    await jogar(page, 'e2e4')
    await esperarLances(page, 1)
    const aviso = page.getByText('O computador não respondeu')

    // aos 10 s ainda não há aviso; passados os 15 s, sim
    await page.clock.fastForward(10_000)
    await expect(aviso).toHaveCount(0)
    await page.clock.fastForward(5_000)
    await expect(aviso).toBeVisible()
    const tentar = page.getByRole('button', { name: 'Tentar de novo' })
    await expect(tentar).toBeVisible()

    // a posição é a mesma: o lance da pessoa continua lá, e a CPU não jogou
    expect(await pecaEm(page, 'e4')).toBe('wp')
    expect(await pecaEm(page, 'e7')).toBe('bp')
    expect(await textoDosLances(page)).toBe('1. e4')

    await tentar.click()
    await esperarLances(page, 2)
    expect(await pecaEm(page, 'e5')).toBe('bp')
    await expect(aviso).toHaveCount(0)
  })

  test('PLY-09 se o motor não carrega, a tela mostra o mesmo aviso e a posição fica guardada', async ({ page }) => {
    await usarMotorRoteirizado(page, { moves: ['e7e5'], failures: ['load', 'load'] })
    await comecarPartida(page)
    await jogar(page, 'e2e4')
    await expect(page.getByText('O computador não respondeu')).toBeVisible()
    expect(await textoDosLances(page)).toBe('1. e4')

    // a segunda tentativa falha de novo e a tela segue avisando; a terceira resolve
    await page.getByRole('button', { name: 'Tentar de novo' }).click()
    await expect(page.getByText('O computador não respondeu')).toBeVisible()
    await esperarLances(page, 1)
    await page.getByRole('button', { name: 'Tentar de novo' }).click()
    await esperarLances(page, 2)
    await expect(lances(page)).toContainText('e5')
  })
})
