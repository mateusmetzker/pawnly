import type { Page } from '@playwright/test'

/**
 * Tempo medido dentro da página, com `performance.now()`: do último gesto
 * (clique ou tecla) até o texto esperado aparecer no elemento. O relógio do
 * runner não entra na conta, então a carga da máquina de teste e a ida e volta
 * do Playwright não mudam o resultado (design, "Tempo no e2e").
 */

interface Medida {
  gesto: number
  mudou: number
}

/** Começa a medir: marca o instante de cada gesto e o instante em que `seletor` passa a conter `texto`. */
export async function medirAte(page: Page, seletor: string, texto: string): Promise<void> {
  await page.evaluate(
    ({ seletor: alvo, texto: esperado }) => {
      const medida: Medida = { gesto: 0, mudou: 0 }
      ;(window as unknown as { __pawnlyMedida: Medida }).__pawnlyMedida = medida
      const marcarGesto = () => {
        if (medida.mudou === 0) medida.gesto = performance.now()
      }
      document.addEventListener('click', marcarGesto, { capture: true })
      document.addEventListener('keydown', marcarGesto, { capture: true })
      const conferir = () => {
        if (medida.mudou === 0 && document.querySelector(alvo)?.textContent?.includes(esperado)) {
          medida.mudou = performance.now()
        }
      }
      new MutationObserver(conferir).observe(document.body, { subtree: true, childList: true, characterData: true })
    },
    { seletor, texto },
  )
}

/** Espera a mudança acontecer e devolve os milissegundos entre o último gesto e ela. */
export async function tempoMedido(page: Page): Promise<number> {
  const handle = await page.waitForFunction(() => {
    const medida = (window as unknown as { __pawnlyMedida?: Medida }).__pawnlyMedida
    return medida && medida.mudou > 0 ? medida.mudou - medida.gesto : false
  })
  return (await handle.jsonValue()) as number
}
