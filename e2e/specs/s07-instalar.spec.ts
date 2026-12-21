import type { Page } from '@playwright/test'
import { expect, test } from '../support/fixtures'

// S7: o app é instalável (PWA-01) e a tela "Instalar app" mostra os passos da plataforma do
// aparelho, com o botão "Instalar" quando o navegador permite (PWA-02) e o Pip com uma frase (MAS-09).

const PASSOS = {
  android: ['Toque no menu ⋮ do Chrome.', 'Escolha Instalar app.', 'Abra o Pawnly pela tela inicial.'],
  ios: ['Toque em Compartilhar no Safari.', 'Escolha Adicionar à Tela de Início.', 'Abra o Pawnly pela tela inicial.'],
  desktop: [
    'Clique no ícone de instalar na barra de endereço.',
    'Confirme em Instalar.',
    'Abra o Pawnly pelo menu de aplicativos.',
  ],
} as const

const FRASE = {
  telaInicial: 'Instale e eu fico na sua tela inicial, até sem internet.',
  computador: 'Instale e eu fico no seu menu de aplicativos, até sem internet.',
} as const

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'

/** O texto de cada passo, sem o número. */
function passos(page: Page) {
  return page.getByRole('list', { name: 'Passo a passo' }).locator('li > span')
}

interface IconeDoManifesto {
  src: string
  sizes: string
  type: string
  purpose?: string
}

test.describe('S7: instalar o app', () => {
  test('PWA-01 o app serve um manifesto e um service worker, e o navegador o aceita como instalável', async ({
    page,
    context,
  }) => {
    await page.goto('/app')

    // o manifesto está ligado à página e descreve o app
    const endereco = await page.locator('link[rel="manifest"]').getAttribute('href')
    expect(endereco).toBe('/manifest.webmanifest')
    const resposta = await page.request.get(endereco as string)
    expect(resposta.status()).toBe(200)
    expect(resposta.headers()['content-type']).toContain('application/manifest+json')
    const manifesto = (await resposta.json()) as Record<string, unknown> & { icons: IconeDoManifesto[] }
    expect(manifesto).toMatchObject({ name: 'Pawnly', start_url: '/app', display: 'standalone' })

    // os ícones de 192 e 512 existem, são PNG e têm o tamanho que o manifesto diz
    for (const tamanho of ['192x192', '512x512']) {
      const icone = manifesto.icons.find((item) => item.sizes === tamanho && item.purpose === undefined)
      expect(icone, `ícone ${tamanho}`).toBeDefined()
      const medido = await page.evaluate(
        async (src) => {
          const arquivo = await (await fetch(src)).blob()
          const imagem = await createImageBitmap(arquivo)
          return { tipo: arquivo.type, tamanho: `${imagem.width}x${imagem.height}` }
        },
        (icone as IconeDoManifesto).src,
      )
      expect(medido).toEqual({ tipo: 'image/png', tamanho })
    }

    // o service worker registra com o escopo do site inteiro e assume a página
    const registro = await page.evaluate(async () => {
      const pronto = await navigator.serviceWorker.ready
      return { escopo: pronto.scope, script: pronto.active?.scriptURL }
    })
    expect(registro).toEqual({ escopo: 'http://localhost/', script: 'http://localhost/sw.js' })
    await expect
      .poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL ?? null))
      .toBe('http://localhost/sw.js')

    // o veredito do próprio Chromium: nada impede a instalação. A janela do teste é anônima, e
    // esse é o único motivo que ele pode dar aqui.
    const cdp = await context.newCDPSession(page)
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors')
    expect(installabilityErrors.map((erro) => erro.errorId).filter((id) => id !== 'in-incognito')).toEqual([])
  })

  test('PWA-02 "Instalar app", nos ajustes, abre os passos da plataforma do aparelho', async ({ page, isMobile }) => {
    await page.goto('/app/ajustes')
    await page.getByRole('link', { name: 'Instalar app' }).click()
    await expect(page).toHaveURL(/\/app\/instalar$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Instalar o Pawnly' })).toBeVisible()
    // o projeto de celular se apresenta como Android; o de desktop, como computador
    await expect(passos(page)).toHaveText(isMobile ? PASSOS.android : PASSOS.desktop)
  })

  test('PWA-02 o botão "Instalar" só existe quando o navegador permite, e abre o pedido de instalação', async ({
    page,
  }) => {
    await page.goto('/app/instalar')
    await expect(passos(page)).toHaveCount(3)
    const instalar = page.getByRole('button', { name: 'Instalar', exact: true })
    await expect(instalar).toHaveCount(0)

    // O Chromium sem janela não dispara o convite de verdade: o teste entrega o mesmo evento
    // que o navegador entrega, e conta quantas vezes o pedido foi aberto.
    await page.evaluate(() => {
      const contador = window as unknown as { pedidosDeInstalacao: number }
      contador.pedidosDeInstalacao = 0
      const convite = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
        prompt: async () => {
          contador.pedidosDeInstalacao++
        },
      })
      window.dispatchEvent(convite)
    })

    await instalar.click()
    await expect(
      page.getByRole('status').filter({ hasText: 'Pedido de instalação enviado ao navegador.' }),
    ).toBeVisible()
    expect(await page.evaluate(() => (window as unknown as { pedidosDeInstalacao: number }).pedidosDeInstalacao)).toBe(
      1,
    )
    await expect(instalar).toHaveCount(0)
  })

  test('MAS-09 a tela de instalar mostra o Pip com uma frase', async ({ page, isMobile }) => {
    await page.goto('/app/instalar')
    const balao = page.getByRole('status').filter({ hasText: isMobile ? FRASE.telaInicial : FRASE.computador })
    await expect(balao).toBeVisible()
    await expect(balao.locator('[data-pip="feliz"] svg')).toHaveAttribute('aria-hidden', 'true')
    await expect(page.locator('.pipb')).toHaveCount(1)
  })

  test.describe('num iPhone', () => {
    test.use({ userAgent: IPHONE })

    test('PWA-02 no iPhone os passos são os do Safari', async ({ page }) => {
      await page.goto('/app/instalar')
      await expect(passos(page)).toHaveText(PASSOS.ios)
    })
  })

  test.describe('em tela estreita', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('PWA-02 a pessoa escolhe outra plataforma e vê os passos dela', async ({ page }) => {
      await page.goto('/app/instalar')
      await expect(passos(page)).toHaveCount(3)
      for (const [botao, esperado] of [
        ['iPhone', PASSOS.ios],
        ['Android', PASSOS.android],
        ['Computador', PASSOS.desktop],
      ] as const) {
        await page.getByRole('button', { name: botao, exact: true }).click()
        await expect(page.getByRole('button', { name: botao, exact: true })).toHaveAttribute('aria-pressed', 'true')
        await expect(passos(page)).toHaveText(esperado)
      }
    })
  })
})
