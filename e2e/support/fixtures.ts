import { test as base, expect } from '@playwright/test'
import { limparChaveOffline } from './offline'

/**
 * `test` e `expect` de toda spec do Pawnly: `import { expect, test } from '../support/fixtures'`.
 *
 * Em cima do Playwright entra uma fixture automática, o `diario`, que anota o que a página
 * pediu e o que ela reclamou. No fim de cada teste ela cobra a regra N4: a página não pede
 * nada a outra origem. A única exceção é o provedor OIDC falso do teste de Google.
 */

/** A origem do app no e2e. O navegador divide a rede do serviço `web`. */
export const ORIGEM = 'http://localhost'

/** O provedor OIDC falso (docker/compose.e2e.yaml). */
export const ORIGEM_OIDC = 'http://mock-oidc:8080'

const ORIGENS_PERMITIDAS: readonly string[] = [ORIGEM, ORIGEM_OIDC]
const PROTOCOLOS_DE_REDE: readonly string[] = ['http:', 'https:', 'ws:', 'wss:']

export interface ViolacaoCsp {
  /** O que o navegador barrou: uma URL, `inline`, `eval`... */
  bloqueado: string
  diretiva: string
  pagina: string
}

export interface Diario {
  /** Mensagens `console.error` de qualquer página do contexto. */
  errosDeConsole: string[]
  /** Exceções não tratadas nas páginas. */
  errosDePagina: string[]
  /** Pedidos (feitos ou barrados pela CSP) a origens que não são do app. Tem de ficar vazio (N4). */
  pedidosExternos: string[]
  /** Tudo o que a Content-Security-Policy barrou. */
  violacoesCsp: ViolacaoCsp[]
}

function origemExterna(url: string): boolean {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return false
  }
  if (!PROTOCOLOS_DE_REDE.includes(parsed.protocol)) return false
  return !ORIGENS_PERMITIDAS.includes(parsed.origin)
}

export const test = base.extend<{ diario: Diario }>({
  diario: [
    async ({ context }, use) => {
      const diario: Diario = { errosDeConsole: [], errosDePagina: [], pedidosExternos: [], violacoesCsp: [] }

      context.on('request', (request) => {
        if (origemExterna(request.url())) diario.pedidosExternos.push(request.url())
      })
      context.on('console', (message) => {
        if (message.type() === 'error') diario.errosDeConsole.push(message.text())
      })
      context.on('weberror', (webError) => {
        diario.errosDePagina.push(webError.error().message)
      })

      // Pedido que a CSP barra pode nem chegar à rede: a página avisa pelo evento do navegador.
      await context.exposeBinding('__pawnlyCsp', ({ page }, violacao: { bloqueado: string; diretiva: string }) => {
        diario.violacoesCsp.push({ ...violacao, pagina: page.url() })
        if (origemExterna(violacao.bloqueado)) diario.pedidosExternos.push(violacao.bloqueado)
      })
      await context.addInitScript(() => {
        document.addEventListener('securitypolicyviolation', (event) => {
          const avisar = (window as unknown as { __pawnlyCsp?: (v: { bloqueado: string; diretiva: string }) => void })
            .__pawnlyCsp
          avisar?.({ bloqueado: event.blockedURI, diretiva: event.effectiveDirective })
        })
      })

      await use(diario)

      // Um teste que caiu no meio do offline não pode deixar a stack sem rede para o próximo.
      limparChaveOffline()

      expect(
        [...new Set(diario.pedidosExternos)],
        'N4: a página pediu algo a outra origem (só a própria origem é permitida)',
      ).toEqual([])
    },
    { auto: true },
  ],
})

export { expect }
