import type { Page } from '@playwright/test'
import { entrarComSessao, novaConta, novoEmail } from '../support/conta'
import { expect, test } from '../support/fixtures'
import { enderecoDe, rotasPresentes } from '../support/rotas'
import { comecarPartida, usarMotorRoteirizado } from './s05-apoio'

// S8: a matriz de telas (design, "Matriz"). Roda nos quatro projetos e cresce sozinha: as rotas
// são as das pastas de feature que existem no checkout.

const ROTAS = rotasPresentes()

/** Só há retorno do Google com um código; sem ele a tela redireciona, e a matriz a mede assim mesmo. */
const enderecos = ROTAS.map((rota) => enderecoDe(rota))

/** Espera a tela assentar: o título ou o conteúdo apareceu e nada está carregando. */
async function abrir(page: Page, endereco: string): Promise<void> {
  await page.goto(endereco)
  await assentar(page)
}

async function assentar(page: Page): Promise<void> {
  await expect(page.locator('#root :is(h1, h2, [role="grid"])').first()).toBeAttached()
  await page.waitForLoadState('networkidle')
  await expect(page.locator('.load')).toHaveCount(0)
}

/** O que passa da largura da tela. Lista vazia é o que se quer. */
async function rolagemHorizontal(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const largura = document.documentElement.clientWidth
    const achados: string[] = []
    if (document.documentElement.scrollWidth > largura) {
      achados.push(`página com ${document.documentElement.scrollWidth}px em ${largura}px`)
    }
    // o tabuleiro e a casca não podem sair da tela nem escondidos por um overflow de fora
    for (const node of document.querySelectorAll('[role="grid"], .shell-main, .tabs')) {
      if (node.closest('[aria-hidden="true"], [inert], .lp .scr')) continue
      const caixa = node.getBoundingClientRect()
      if (caixa.width > 0 && (caixa.left < -0.5 || caixa.right > largura + 0.5)) {
        achados.push(`${node.className || node.getAttribute('role')} de ${caixa.left} a ${caixa.right}`)
      }
    }
    return achados
  })
}

/** Os controles com alvo de toque menor que 44 px (UI-04). */
async function alvosPequenos(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const controles =
      'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="switch"], [role="tab"], [data-sq][tabindex]'
    const achados: string[] = []
    for (const node of document.querySelectorAll<HTMLElement>(controles)) {
      if (node.closest('[inert], [aria-hidden="true"]')) continue
      if (!node.checkVisibility({ checkOpacity: false, checkVisibilityCSS: true })) continue
      // caixa de marcar dentro do rótulo: quem recebe o toque é o rótulo inteiro
      const alvo = node.matches('input') ? (node.closest('label') ?? node) : node
      const caixa = alvo.getBoundingClientRect()
      // escondido só para os olhos (leitor de tela)
      if (caixa.width <= 1 || caixa.height <= 1) continue
      if (caixa.width < 43.5 || caixa.height < 43.5) {
        const nome = (node.getAttribute('aria-label') ?? node.textContent ?? '').trim().slice(0, 40)
        achados.push(
          `${node.tagName.toLowerCase()}.${node.getAttribute('class') ?? ''} "${nome}" ${Math.round(caixa.width)}x${Math.round(caixa.height)}`,
        )
      }
    }
    return [...new Set(achados)]
  })
}

/** Animações que se repetem sem fim e transições que andam (UI-07). */
async function emMovimento(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    document
      .getAnimations()
      .filter((animation) => {
        const tempo = animation.effect?.getComputedTiming()
        return (
          animation.playState === 'running' && !!tempo && (tempo.iterations === Infinity || Number(tempo.duration) > 50)
        )
      })
      .map((animation) => {
        const alvo = (animation.effect as KeyframeEffect | null)?.target
        const nome = (animation as CSSAnimation).animationName ?? (animation as CSSTransition).transitionProperty
        return `${nome} em ${alvo?.getAttribute('class') ?? alvo?.tagName}`
      }),
  )
}

/** Desenhos do Pip sem `aria-hidden` (MAS-10). */
async function pipsExpostos(page: Page): Promise<number> {
  return page.locator('svg.pip:not([aria-hidden="true"])').count()
}

/** Cada tela da matriz, como convidado, mais os estados que o endereço sozinho não abre. */
async function percorrer(page: Page, medir: (onde: string) => Promise<void>): Promise<void> {
  await usarMotorRoteirizado(page, { moves: ['e7e5'], hints: ['g1f3'] })
  for (const endereco of enderecos) {
    await abrir(page, endereco)
    await medir(endereco)
  }
  await comecarPartida(page)
  await medir('/app/jogar (partida)')
  await page.getByRole('button', { name: 'Desistir' }).click()
  await medir('/app/jogar (desistir?)')
  await page.getByRole('button', { name: 'Sim' }).click()
  await expect(page.getByTestId('game-result')).toBeVisible()
  await medir('/app/jogar (fim)')
}

test.describe('S8: matriz de telas', () => {
  test('UI-06 nenhuma tela tem rolagem horizontal em 320 px', async ({ page }) => {
    test.setTimeout(240_000)
    await page.setViewportSize({ width: 320, height: 700 })
    const achados: string[] = []
    await percorrer(page, async (onde) => {
      for (const achado of await rolagemHorizontal(page)) achados.push(`${onde}: ${achado}`)
    })
    expect(achados).toEqual([])
  })

  // alvo de toque é medida de celular (design, "Matriz"): todo projeto abre este teste como um
  test.describe('como no celular', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

    test('UI-04 todo controle tem alvo de toque de 44 px', async ({ page }) => {
      test.setTimeout(240_000)
      const achados: string[] = []
      await percorrer(page, async (onde) => {
        for (const achado of await alvosPequenos(page)) achados.push(`${onde}: ${achado}`)
      })
      expect(achados).toEqual([])
    })
  })

  test('MAS-10 todo desenho do Pip é decorativo, em todas as telas', async ({ page }) => {
    test.setTimeout(240_000)
    let desenhos = 0
    const achados: string[] = []
    await percorrer(page, async (onde) => {
      desenhos += await page.locator('svg.pip').count()
      if ((await pipsExpostos(page)) > 0) achados.push(onde)
    })
    expect(desenhos).toBeGreaterThan(5)
    expect(achados).toEqual([])
  })

  test('UI-07 com movimento reduzido nada se repete nem anda em nenhuma tela', async ({ page }) => {
    test.setTimeout(240_000)
    // prova de que a sonda enxerga movimento: sem a preferência, o Pip respira
    await abrir(page, '/app')
    await expect.poll(async () => (await emMovimento(page)).length).toBeGreaterThan(0)

    await page.emulateMedia({ reducedMotion: 'reduce' })
    const achados: string[] = []
    await percorrer(page, async (onde) => {
      for (const achado of await emMovimento(page)) achados.push(`${onde}: ${achado}`)
    })
    expect(achados).toEqual([])
  })

  /** As telas que buscam dados na api, e algo que só aparece com a carga pronta. */
  const COM_CARGA = [
    { onde: '/app', feature: 'inicio' },
    { onde: '/app/trilha', feature: 'trilha' },
    { onde: '/app/licao/:id', feature: 'trilha' },
    { onde: '/app/aberturas', feature: 'aberturas' },
    { onde: '/app/aberturas/:id', feature: 'aberturas' },
    { onde: '/app/quebra-cabecas', feature: 'quebra-cabecas' },
  ]

  for (const { onde } of COM_CARGA) {
    test(`UI-08 ${onde} mostra a carga e, se a api falha, o erro com "Tentar de novo"`, async ({ page }) => {
      const rota = ROTAS.find((candidata) => candidata.caminho === onde)
      expect(rota, onde).toBeDefined()
      let soltar: () => void = () => {}
      const presa = new Promise<void>((resolve) => {
        soltar = resolve
      })
      await page.route('**/v1/**', async (route) => {
        await presa
        await route.fulfill({ status: 500, json: { error: { code: 'internal', message: 'boom' } } })
      })
      await page.goto(enderecoDe(rota as (typeof ROTAS)[number]))
      await expect(page.locator('.load[role="status"]').first()).toBeVisible()

      soltar()
      const tentar = page.getByRole('button', { name: 'Tentar de novo' }).first()
      await expect(tentar).toBeVisible({ timeout: 30_000 })

      await page.unroute('**/v1/**')
      await tentar.click()
      await assentar(page)
      await expect(page.getByRole('button', { name: 'Tentar de novo' })).toHaveCount(0)
    })
  }

  test('UI-08 /app/conta mostra a carga e, se a api falha, o erro com "Tentar de novo"', async ({ page, request }) => {
    await entrarComSessao(page, await novaConta(request))
    await page.route('**/v1/me', (route) =>
      route.fulfill({ status: 500, json: { error: { code: 'internal', message: 'boom' } } }),
    )
    await page.goto('/app/conta')
    const tentar = page.getByRole('button', { name: 'Tentar de novo' })
    await expect(tentar).toBeVisible({ timeout: 30_000 })
    await page.unroute('**/v1/me')
    await tentar.click()
    await expect(tentar).toHaveCount(0)
  })

  test('UI-06 com um e-mail muito longo nenhuma tela da conta passa da largura', async ({ page, request }) => {
    test.setTimeout(180_000)
    const email = novoEmail().replace('e2e+', `e2e+${'nomecomprido'.repeat(3)}.`)
    await entrarComSessao(page, await novaConta(request, { email }))
    for (const largura of [320, 390, 1280]) {
      await page.setViewportSize({ width: largura, height: 800 })
      for (const endereco of ['/app', '/app/conta', '/app/ajustes', '/app/progresso']) {
        await abrir(page, endereco)
        expect(await rolagemHorizontal(page), `${endereco} em ${largura}px`).toEqual([])
        // nada dentro da barra lateral sai dela
        const fora = await page.evaluate(() => {
          const barra = document.querySelector('.side')
          if (!barra) return []
          const limite = barra.getBoundingClientRect().right
          return [...barra.querySelectorAll('*')]
            .filter((node) => node.getBoundingClientRect().right > limite + 0.5)
            .map((node) => `${node.tagName} ${node.getAttribute('class')}`)
        })
        expect(fora, `barra lateral em ${endereco}`).toEqual([])
        if (largura >= 1024) {
          const sobra = await page.locator('.side').evaluate((node) => node.scrollWidth - node.clientWidth)
          expect(sobra, `rolagem da barra em ${endereco}`).toBeLessThanOrEqual(0)
        }
      }
    }
  })
})
