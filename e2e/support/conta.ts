import { randomUUID } from 'node:crypto'
import type { APIRequestContext, Page } from '@playwright/test'

/**
 * Contas de teste. Cada teste cria a própria conta (`e2e+<uuid>@pawnly.test`), então nenhum
 * teste depende do que outro deixou no banco.
 */

/** A sessão que a api devolve no cadastro e no login (contrato `Session` de /v1). */
export interface Sessao {
  token: string
  expiresAt: string
  user: { id: string; email: string }
}

export interface ContaDeTeste extends Sessao {
  email: string
  senha: string
}

export const SENHA_E2E = 'xadrez-e2e-2026'

export function novoEmail(): string {
  return `e2e+${randomUUID()}@pawnly.test`
}

/** Cria uma conta nova pela api (`POST /v1/auth/signup`) e devolve a sessão dela. */
export async function novaConta(
  request: APIRequestContext,
  dados: { email?: string; senha?: string } = {},
): Promise<ContaDeTeste> {
  const email = dados.email ?? novoEmail()
  const senha = dados.senha ?? SENHA_E2E
  const resposta = await request.post('/v1/auth/signup', { data: { email, password: senha, age13: true } })
  if (resposta.status() !== 201) {
    throw new Error(`novaConta: POST /v1/auth/signup respondeu ${resposta.status()}: ${await resposta.text()}`)
  }
  const sessao = (await resposta.json()) as Sessao
  return { ...sessao, email, senha }
}

/**
 * Abre a página já com a sessão: grava `pawnly-session` no `localStorage`, como a tela de
 * entrar faria. Chame antes do primeiro `page.goto`. Grava uma vez por aba, então sair da
 * conta durante o teste continua valendo depois de navegar.
 */
export async function entrarComSessao(page: Page, sessao: Sessao): Promise<void> {
  const guardada: Sessao = { token: sessao.token, expiresAt: sessao.expiresAt, user: sessao.user }
  await page.addInitScript((valor) => {
    if (sessionStorage.getItem('pawnly-e2e-sessao') !== null) return
    sessionStorage.setItem('pawnly-e2e-sessao', '1')
    localStorage.setItem('pawnly-session', JSON.stringify(valor))
  }, guardada)
}
