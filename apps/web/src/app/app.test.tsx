import { act, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { store } from '../lib/store'
import { renderApp } from '../test/harness'
import { mockMatchMedia } from '../test/setup'
import { WIDE_QUERY } from '../ui'
import { defineFeature, type Feature } from './feature'
import { buildRegistry, registry } from './registry'

afterEach(() => {
  vi.unstubAllGlobals()
})

function Screen() {
  return null
}

function feature(id: string, extra: Partial<Feature> = {}): Feature {
  return defineFeature({ id, routes: [{ path: `/app/${id}`, Component: Screen }], ...extra })
}

const inicio = defineFeature({
  id: 'inicio',
  routes: [{ path: '/app', Component: Screen }],
  nav: { labelKey: 'inicio.nav', icon: 'home', order: 10, tab: 'inicio' },
})
const trilha = defineFeature({
  id: 'trilha',
  routes: [
    { path: '/app/trilha', Component: Screen },
    { path: '/app/licao/:id', Component: Screen, immersive: true },
  ],
  nav: { labelKey: 'trilha.nav', icon: 'trail', order: 20, tab: 'trilha' },
})
const treinar = feature('treinar', {
  nav: { labelKey: 'treinar.nav', icon: 'target', order: 25, tab: 'treinar', hubOf: 'treinar' },
})
const puzzles = feature('quebra-cabecas', {
  nav: { labelKey: 'x.puzzles', icon: 'puzzle', order: 30, tab: 'treinar', group: 'treinar' },
})
const jogar = feature('jogar', {
  nav: { labelKey: 'x.play', icon: 'knight', order: 50, tab: 'treinar', group: 'treinar' },
})
const progresso = feature('progresso', {
  nav: { labelKey: 'x.progress', icon: 'chart', order: 60, tab: 'progresso' },
})

describe('registro de features', () => {
  it('LES-02 o app registra sozinho as features que existem: início, trilha (com a lição), treinar e ajustes', () => {
    expect(registry.features.map((item) => item.id)).toEqual(
      expect.arrayContaining(['inicio', 'trilha', 'treinar', 'ajustes']),
    )
    expect(registry.appRoutes.map((route) => route.path)).toEqual(
      expect.arrayContaining(['/app', '/app/trilha', '/app/licao/:id', '/app/treinar', '/app/ajustes']),
    )
    expect(registry.immersiveBases).toContain('/app/licao')
  })

  it('LES-02 a navegação sai na ordem reservada, com o que é aba e o que vai na barra lateral', () => {
    const built = buildRegistry([progresso, jogar, puzzles, treinar, trilha, inicio])
    expect(built.navItems.map((item) => [item.to, item.tab, item.side])).toEqual([
      ['/app', true, true],
      ['/app/trilha', true, true],
      ['/app/treinar', true, false],
      ['/app/quebra-cabecas', false, true],
      ['/app/jogar', false, true],
      ['/app/progresso', true, true],
    ])
    // a aba Treinar fica marcada nas telas do grupo; a aba Trilha, na lição
    expect(built.navItems.find((item) => item.to === '/app/treinar')?.match).toEqual([
      '/app/quebra-cabecas',
      '/app/jogar',
    ])
    expect(built.navItems.find((item) => item.to === '/app/trilha')?.match).toEqual(['/app/licao'])
    expect(built.trainItems.map((item) => item.id)).toEqual(['quebra-cabecas', 'jogar'])
  })

  it('LES-02 só aparece na navegação o que está registrado; o hub Treinar some enquanto o grupo está vazio', () => {
    const built = buildRegistry([inicio, trilha, treinar])
    expect(built.navItems.map((item) => item.to)).toEqual(['/app', '/app/trilha'])
    expect(built.appRoutes.map((route) => route.path)).toContain('/app/treinar')
  })

  it('LES-02 cartões da tela inicial e links de ajustes saem na ordem de cada um, venham de onde vierem', () => {
    const built = buildRegistry([
      feature('b', {
        homeCard: { order: 40, Component: Screen },
        settingsLinks: [{ labelKey: 'b', to: '/app/b', icon: 'user', order: 20 }],
      }),
      feature('a', {
        homeCard: [
          { order: 90, Component: Screen },
          { order: 20, Component: Screen },
        ],
        settingsLinks: [{ labelKey: 'a', to: '/app/a', icon: 'user', order: 10 }],
      }),
    ])
    expect(built.homeCards.map((card) => [card.id, card.order])).toEqual([
      ['a', 20],
      ['b', 40],
      ['a', 90],
    ])
    expect(built.settingsLinks.map((link) => link.to)).toEqual(['/app/a', '/app/b'])
  })

  it('LES-02 página fora de /app fica fora da casca', () => {
    const built = buildRegistry([inicio, defineFeature({ id: 'landing', routes: [{ path: '/', Component: Screen }] })])
    expect(built.pageRoutes.map((route) => route.path)).toEqual(['/'])
    expect(built.appRoutes.map((route) => route.path)).toEqual(['/app'])
  })

  it('LES-02 duas features não podem repetir id, rota nem ordem: o registro falha dizendo quem colidiu', () => {
    expect(() => buildRegistry([inicio, inicio])).toThrow(/feature repetida: "inicio"/)
    expect(() =>
      buildRegistry([trilha, feature('outra', { routes: [{ path: '/app/trilha', Component: Screen }] })]),
    ).toThrow(/\/app\/trilha.*"outra".*"trilha"|\/app\/trilha.*"trilha".*"outra"/)
    expect(() =>
      buildRegistry([inicio, feature('x', { nav: { labelKey: 'x', icon: 'home', order: 10, tab: 'progresso' } })]),
    ).toThrow(/mesma ordem 10/)
    expect(() =>
      buildRegistry([
        feature('y', { nav: { labelKey: 'y', icon: 'home', order: 70, tab: 'trilha', group: 'treinar' } }),
      ]),
    ).toThrow(/grupo treinar/)
  })
})

describe('casca do app', () => {
  it('LES-02 no celular a casca mostra as abas das features registradas, com a atual marcada', async () => {
    // Só as features do S1: a lista de abas não muda quando outro slice registra a sua.
    const s1 = buildRegistry(
      registry.features.filter((item) => ['inicio', 'trilha', 'treinar', 'ajustes'].includes(item.id)),
    )
    await renderApp('/app/trilha', { registry: s1 })
    const tabs = await screen.findByRole('navigation', { name: 'Navegação do app' })
    const links = within(tabs).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual(['Início', 'Trilha'])
    expect(within(tabs).getByRole('link', { name: 'Trilha' })).toHaveAttribute('aria-current', 'page')
    expect(within(tabs).getByRole('link', { name: 'Início' })).not.toHaveAttribute('aria-current')
    expect(screen.queryByRole('complementary', { name: 'Barra lateral' })).not.toBeInTheDocument()
  })

  it('LES-02 a partir de 1024 px entra a barra lateral, com a sequência e o caminho para os ajustes', async () => {
    mockMatchMedia(WIDE_QUERY, true)
    const app = await renderApp('/app')
    const side = await screen.findByRole('complementary', { name: 'Barra lateral' })
    expect(within(side).getByRole('link', { name: 'Início' })).toHaveAttribute('aria-current', 'page')
    expect(within(side).getByRole('link', { name: 'Trilha' })).toBeInTheDocument()
    expect(within(side).getByText('0 dias')).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Navegação do app' })).not.toBeInTheDocument()

    await app.user.click(within(side).getByRole('link', { name: /Convidado/ }))
    expect(app.path()).toBe('/app/ajustes')
  })

  it('LES-02 a tela da lição é de foco: no celular as abas somem', async () => {
    await renderApp('/app/licao/o-peao')
    await screen.findByRole('grid')
    expect(screen.queryByRole('navigation', { name: 'Navegação do app' })).not.toBeInTheDocument()
  })

  it('LES-02 a raiz do site leva ao app enquanto não houver página de apresentação', async () => {
    // Só as features do S1: a apresentação (S8) passou a ocupar `/`.
    const s1 = buildRegistry(
      registry.features.filter((item) => ['inicio', 'trilha', 'treinar', 'ajustes'].includes(item.id)),
    )
    const app = await renderApp('/', { registry: s1 })
    expect(await screen.findByTestId('streak-count')).toBeInTheDocument()
    expect(app.path()).toBe('/app')
  })

  it('LES-02 endereço que não existe mostra o Pip, uma frase e o caminho de volta', async () => {
    const app = await renderApp('/app/nao-existe')
    expect(
      await screen.findByText('Essa página não existe por aqui, mas o tabuleiro continua no lugar.'),
    ).toBeInTheDocument()
    await app.user.click(screen.getByRole('link', { name: 'Voltar ao início' }))
    expect(app.path()).toBe('/app')
  })

  it('API-01 toda chamada que as telas fazem vai para /v1, na mesma origem', async () => {
    const app = await renderApp('/app')
    await app.user.click(await screen.findByRole('link', { name: /Começar a lição 1/ }))
    await screen.findByRole('grid')
    const urls = app.api.calls.map((call) => call.url)
    expect(urls).toEqual(
      expect.arrayContaining(['/v1/content/trail', '/v1/content/openings', '/v1/content/lessons/o-peao']),
    )
    for (const url of urls) expect(url).toMatch(/^\/v1\//)
  })

  it('MAS-06 ao fechar um nível da trilha a casca mostra o Pip de coroa com a frase da conquista', async () => {
    await renderApp('/app', {
      seed: async (seedStore) => {
        await seedStore.appendEvent('lesson.completed', { lessonId: 'o-peao' })
      },
    })
    await screen.findByTestId('streak-count')
    expect(document.querySelector('[data-pip="vitoria"]')).toBeNull()

    await act(async () => {
      await store.appendEvent('lesson.completed', { lessonId: 'o-cavalo' })
    })
    const sentence = await screen.findByText('Você concluiu o nível Iniciante da trilha. Que conquista!')
    expect(sentence.closest('.celeb')?.querySelector('[data-pip="vitoria"]')).not.toBeNull()
  })
})
