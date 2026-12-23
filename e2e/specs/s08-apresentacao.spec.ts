import { expect, ORIGEM, test } from '../support/fixtures'

// S8: a apresentação (`/`), a privacidade e as licenças no navegador de verdade, sobre o build.
// A fixture `diario` já falha o teste se qualquer pedido sair da própria origem (PRV-01).

/** Os endereços de fora que o build pode citar: links de /licencas e textos de bibliotecas. */
const CITADOS = [
  // o repositório do projeto, nos botões e no comando de clonar da apresentação
  /^https:\/\/github\.com\/mateusmetzker\/pawnly/,
  /^https:\/\/(github\.com\/(official-stockfish|nmrugg|rsms|googlefonts)\/)/,
  /^https:\/\/(database\.lichess\.org|creativecommons\.org|openfontlicense\.org|www\.gnu\.org)/,
  // fontes e peças do clube, citadas na página de licenças
  /^https:\/\/(github\.com\/(ateliertriay|erikdkennedy)\/|commons\.wikimedia\.org\/)/,
  // espaços de nomes do XML e do JSON Schema: identificadores, nunca buscados
  /^https?:\/\/(www\.w3\.org|json-schema\.org)\//,
  // endereços que React, React Router e Workbox põem nas mensagens de erro
  // (o do ungap é o aviso do `useSearchParams` sobre navegador sem URLSearchParams)
  /^https:\/\/github\.com\/ungap\/url-search-params\.?$/,
  /^https:\/\/(react\.dev\/errors|reactrouter\.com|bit\.ly)\//,
  // base fictícia para montar URL e o prefixo `http://` solto
  /^https?:\/\/(localhost)?$/,
]

test.describe('S8: apresentação, privacidade e licenças', () => {
  test('PRV-01 percorrer a apresentação, a privacidade e as licenças não pede nada a outra origem', async ({
    page,
    diario,
  }) => {
    const pedidos: string[] = []
    page.on('request', (request) => pedidos.push(request.url()))
    for (const caminho of ['/', '/privacidade', '/licencas']) {
      await page.goto(caminho)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      // rola a página inteira, para tudo o que carrega sob demanda carregar
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += window.innerHeight) {
          window.scrollTo(0, y)
          await new Promise((pronto) => setTimeout(pronto, 50))
        }
      })
      await page.waitForLoadState('networkidle')
    }
    expect(pedidos.length).toBeGreaterThan(5)
    expect(pedidos.filter((url) => /^https?:/.test(url) && new URL(url).origin !== ORIGEM)).toEqual([])
    expect(diario.violacoesCsp).toEqual([])
  })

  test('PRV-01 o build publicado só cita de fora os links de licença e textos de biblioteca', async ({ request }) => {
    const vistos = new Set<string>()
    const fila = ['/index.html']
    const fora: string[] = []
    while (fila.length > 0) {
      const caminho = fila.pop() as string
      if (vistos.has(caminho)) continue
      vistos.add(caminho)
      const resposta = await request.get(caminho)
      expect(resposta.status(), caminho).toBe(200)
      const texto = await resposta.text()
      for (const [achado] of texto.matchAll(/\/?assets\/[\w.-]+\.(?:js|css)/g))
        fila.push(`/${achado.replace(/^\//, '')}`)
      for (const [url] of texto.matchAll(/(?:https?|wss?):\/\/[\w.~:/?#@!$&=+%-]*/g)) {
        if (!CITADOS.some((regra) => regra.test(url))) fora.push(`${caminho}: ${url}`)
      }
    }
    expect(vistos.size).toBeGreaterThanOrEqual(3)
    expect(fora).toEqual([])
  })

  test('UI-01 a apresentação abre em /, joga no tabuleiro do topo e leva ao app sem conta', async ({
    page,
    diario,
  }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('O clube está aberto')
    await expect(page.locator('body')).not.toContainText(/prot[oó]tipo/i)

    const topo = page.locator('#inicio')
    await topo.locator('[role="grid"] [data-sq="e2"]').click()
    await topo.locator('[role="grid"] [data-sq="e4"]').click()
    await expect(topo.locator('[data-p="e4"]')).toHaveCount(1)

    await page.getByRole('link', { name: 'Começar sem conta' }).click()
    await expect(page).toHaveURL(`${ORIGEM}/app`)
    await expect(page.getByTestId('streak-count').first()).toBeAttached()
    expect(diario.errosDePagina).toEqual([])
  })

  test('UI-06 apresentação, privacidade e licenças não têm rolagem horizontal em 320 px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 })
    for (const caminho of ['/', '/privacidade', '/licencas']) {
      await page.goto(caminho)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      const larguras = await page.evaluate(() => [
        document.documentElement.scrollWidth,
        document.documentElement.clientWidth,
      ])
      expect(larguras[0], caminho).toBeLessThanOrEqual(larguras[1] as number)
    }
  })

  test('PRV-02 a página de privacidade abre no build e diz os quatro dados', async ({ page }) => {
    await page.goto('/privacidade')
    await expect(page.getByRole('heading', { level: 1, name: 'Privacidade' })).toBeVisible()
    await expect(page.getByRole('term')).toContainText(['E-mail', 'Hash da senha', 'Progresso', 'Ajustes'])
  })
})
