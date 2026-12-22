import { expect, test } from '../support/fixtures'
import { casa } from '../support/tabuleiro'
import { comecarPartida, usarMotorRoteirizado } from './s05-apoio'

// No celular, o selo do topo muda a cada lance: nada abaixo do cabeçalho pode sair do lugar.
for (const largura of [320, 360, 390, 430]) {
  for (const fonte of [1, 1.3]) {
    test(`PLY o cabeçalho não muda de altura a cada lance, ${largura} px, fonte ${fonte}`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 844 })
      await usarMotorRoteirizado(page, { moves: ['e7e5'] })
      await comecarPartida(page)
      // pelo CSSOM: a CSP da página recusa <style> injetado
      await page.evaluate((f) => {
        const shell = document.querySelector<HTMLElement>('.shell')!
        shell.style.fontSize = `${Number.parseFloat(getComputedStyle(shell).fontSize) * f}px`
      }, fonte)

      // posições em relação à página, que não dependem da rolagem
      const medir = () =>
        page.evaluate(() => {
          const topo = (s: string) => document.querySelector(s)!.getBoundingClientRect().top + window.scrollY
          const caixa = (s: string) => document.querySelector(s)!.getBoundingClientRect()
          const dica = [...document.querySelectorAll('.game .btns button')].find((b) =>
            b.textContent?.includes('Dica'),
          )!
          return {
            // a lista de lances pode crescer; o resto entre o tabuleiro e os botões, não
            botoes: Math.round(
              dica.getBoundingClientRect().top - caixa('.game .bwrap').bottom - caixa('.game .panel > .mv').height,
            ),
            cabecalho: Math.round(document.querySelector('.game .ah')!.getBoundingClientRect().height),
            tabuleiro: Math.round(topo('.game .bwrap') - topo('.game .ah')),
          }
        })

      const antes = await medir()
      await casa(page, 'e2').click()
      await casa(page, 'e4').click()
      await expect(page.getByTestId('game-turn')).toContainText('ensando')
      const pensando = await medir()
      await expect(page.getByTestId('game-turn')).toContainText('Sua vez')
      const depois = await medir()

      console.log(largura, fonte, JSON.stringify({ antes, pensando, depois }))
      expect(pensando).toEqual(antes)
      expect(depois).toEqual(antes)
    })
  }
}
