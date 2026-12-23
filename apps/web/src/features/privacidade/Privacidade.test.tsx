import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ROUTES } from '@pawnly/core'
import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { allTexts } from '../../lib/i18n'
import { renderApp } from '../../test/harness'
import { REPO } from '../landing/links'
import { EXTERNAL_LINKS } from '../licencas/links'
import { COLLECTED, TECHNICAL } from './Privacidade'

afterEach(() => {
  vi.unstubAllGlobals()
})

/** O bloco da página que tem este título. */
function block(title: string): HTMLElement {
  const heading = screen.getByRole('heading', { level: 2, name: title })
  return heading.closest('section') as HTMLElement
}

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

/** Os arquivos que entram no build: o `index.html` e o `src`, sem testes. */
function buildSources(): string[] {
  const found = readdirSync(SRC, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(tsx?|css|json|html|svg)$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((path) => !/\.(test|demo)\.|\/(test|testing)\/|vitrine/.test(path))
  return [join(SRC, '..', 'index.html'), ...found]
}

/** Endereço citado em comentário não vai para o build. */
function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

describe('nada de fora', () => {
  it('PRV-01 o código que vai para o build não traz endereço de outra origem, fora os links de /licencas e o do repositório', () => {
    const allowed: readonly string[] = [...Object.values(EXTERNAL_LINKS), REPO.url, 'http://www.w3.org/2000/svg']
    const sources = buildSources()
    expect(sources.length).toBeGreaterThan(60)
    const outside = sources.flatMap((path) =>
      [
        ...withoutComments(readFileSync(path, 'utf8')).matchAll(
          /(?:\b(?:https?|wss?):\/\/|(?:src|href)=["']\/\/|url\(["']?\/\/)[^\s"'`)<>]+/g,
        ),
      ]
        .map((match) => match[0])
        .filter((url) => !allowed.includes(url))
        .map((url) => `${relative(SRC, path)}: ${url}`),
    )
    expect(outside).toEqual([])
  })
})

describe('página de privacidade', () => {
  it('PRV-02 /privacidade abre em português e diz os quatro dados coletados: e-mail, hash da senha, progresso e ajustes', async () => {
    const app = await renderApp('/privacidade')
    expect(app.path()).toBe('/privacidade')
    expect(screen.getByRole('heading', { level: 1, name: 'Privacidade' })).toBeInTheDocument()
    expect(document.title).toBe('Privacidade · Pawnly')

    const collected = block('O que guardamos quando você cria uma conta')
    const terms = within(collected)
      .getAllByRole('term')
      .map((term) => term.textContent)
    expect(terms).toEqual(['E-mail', 'Hash da senha', 'Progresso', 'Ajustes'])
    // a senha nunca é guardada; os ajustes não saem do aparelho
    expect(collected).toHaveTextContent('A senha nunca é guardada.')
    expect(collected).toHaveTextContent('ficam só no seu aparelho e não vão para o servidor')
  })

  it('PRV-02 a página lista os dados técnicos que os outros critérios exigem, com o prazo de cada um', async () => {
    await renderApp('/privacidade')
    const technical = block('Dados técnicos que o serviço precisa')
    const terms = within(technical)
      .getAllByRole('term')
      .map((term) => term.textContent)
    expect(terms).toEqual([
      'Identificador da conta Google',
      'Hash do token de sessão',
      'Tentativas de entrar que falharam',
      'Fuso horário de cada atividade',
      'Registros do servidor web',
      'Um cookie técnico no login com Google',
    ])
    expect(technical).toHaveTextContent('Um hash do e-mail junto com o endereço IP, por até 24 horas')
    expect(technical).toHaveTextContent('Mantém você conectado por 30 dias')
    expect(technical).toHaveTextContent('Só se você entrar com o Google')
  })

  it('PRV-02 a lista da página cobre tudo o que o contrato da API recebe de uma pessoa', () => {
    // Cada rota que recebe dado pessoal ou progresso tem o seu item na página. Rota nova no
    // contrato sem item aqui derruba o teste: a página tem de continuar dizendo a verdade.
    const described: Record<string, readonly string[]> = {
      authSignup: ['email', 'password'],
      authLogin: ['email', 'password', 'attempts', 'session'],
      authGoogleStart: ['google', 'cookie'],
      authGoogleCallback: ['google', 'cookie'],
      authGoogleFinish: ['google', 'session'],
      authLogout: ['session'],
      me: ['email'],
      mePassword: ['password'],
      meDelete: ['email'],
      sync: ['progress', 'timezone'],
      meGameGet: ['progress'],
      meGamePut: ['progress'],
    }
    const personal = Object.entries(ROUTES)
      .filter(([, route]) => route.auth || route.url.startsWith('/v1/auth/'))
      .map(([name]) => name)
      .filter((name) => name !== 'authProviders')
    expect(personal.sort()).toEqual(Object.keys(described).sort())

    const listed = new Set<string>([...COLLECTED, ...TECHNICAL])
    for (const items of Object.values(described)) {
      for (const item of items) expect(listed, item).toContain(item)
    }
    const texts = allTexts()
    for (const item of COLLECTED) expect(texts[`privacidade.account.items.${item}.text`]).toBeTruthy()
    for (const item of TECHNICAL) expect(texts[`privacidade.technical.items.${item}.text`]).toBeTruthy()
  })

  it('PRV-02 a página segue a LGPD: direitos, base legal, quem é o controlador, por quanto tempo e idade mínima de 13 anos', async () => {
    await renderApp('/privacidade')
    const rights = block('Seus direitos pela LGPD')
    expect(rights).toHaveTextContent('Lei 13.709/2018')
    expect(within(rights).getAllByRole('listitem')).toHaveLength(5)
    expect(rights).toHaveTextContent('Apagar os seus dados, excluindo a conta.')
    expect(rights).toHaveTextContent('art. 7º, V')
    expect(rights).toHaveTextContent('O controlador dos dados é quem opera o endereço em que você está usando o Pawnly')

    expect(block('Por quanto tempo')).toHaveTextContent('em nenhum caso depois de 30 dias')
    const age = block('Idade mínima')
    expect(age).toHaveTextContent('A conta é para quem tem 13 anos ou mais.')
    expect(age).toHaveTextContent('não pedimos nem guardamos a data de nascimento')
  })

  it('PRV-01 a página diz que não há anúncio nem analytics e que nenhum dado vai a terceiros', async () => {
    await renderApp('/privacidade')
    const never = block('O que o Pawnly não faz')
    expect(never).toHaveTextContent('Não usa analytics, pixel nem SDK de terceiros.')
    expect(never).toHaveTextContent('Não mostra anúncios e não vende nem aluga dados.')
    expect(never).toHaveTextContent('o seu navegador não faz pedido a outros sites')
    expect(block('Terceiros')).toHaveTextContent('Sem esse login, nenhum dado sai do Pawnly.')
  })

  it('PRV-02 a página de privacidade é alcançada pelos ajustes do app e leva de volta ao app', async () => {
    const app = await renderApp('/app/ajustes')
    await app.user.click(await screen.findByRole('link', { name: 'Privacidade' }))
    expect(app.path()).toBe('/privacidade')
    expect(screen.getByRole('heading', { level: 1, name: 'Privacidade' })).toBeInTheDocument()

    await app.user.click(screen.getByRole('link', { name: 'Ver as licenças' }))
    expect(app.path()).toBe('/licencas')
  })
})
