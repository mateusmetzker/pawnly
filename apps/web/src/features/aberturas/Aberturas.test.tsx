import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { content, installFakeApi, renderApp } from '../../test/harness'
import { mockMatchMedia } from '../../test/setup'
import { WIDE_QUERY } from '../../ui'
import { openingsContent } from './test-fixture'

afterEach(() => {
  vi.unstubAllGlobals()
})

function row(name: string): HTMLElement {
  return screen.getByRole('link', { name: new RegExp(name) })
}

describe('lista de aberturas', () => {
  it('OPN-01 a lista mostra, de cada abertura, o nome, a cor a treinar, o nível e as variações vistas do total', async () => {
    await renderApp('/app/aberturas', { content: openingsContent() })
    expect(await screen.findByRole('heading', { name: 'Aberturas' })).toBeInTheDocument()

    expect(row('Abertura Italiana')).toHaveTextContent('De Brancas · Iniciante · 0 de 3 variações')
    expect(row('Defesa Siciliana')).toHaveTextContent('De Pretas · Intermediário · 0 de 2 variações')
    expect(row('Sistema Londres')).toHaveTextContent('De Brancas · Iniciante · 0 de 1 variação')
    expect(row('Sistema Londres')).not.toHaveTextContent('variações')
  })

  it('OPN-01 a contagem acompanha as linhas concluídas: "2 de 3 variações"', async () => {
    await renderApp('/app/aberturas', {
      content: openingsContent(),
      seed: async (store) => {
        await store.appendEvent('opening.line_completed', { openingId: 'italiana', variationId: 'giuoco-piano' })
        await store.appendEvent('opening.line_completed', { openingId: 'italiana', variationId: 'hungara' })
        // a mesma linha de novo e uma variação que saiu do repertório não entram na conta
        await store.appendEvent('opening.line_completed', { openingId: 'italiana', variationId: 'hungara' })
        await store.appendEvent('opening.line_completed', { openingId: 'italiana', variationId: 'removida' })
        await store.appendEvent('opening.line_completed', { openingId: 'siciliana', variationId: 'alapin' })
      },
    })
    await screen.findByRole('heading', { name: 'Aberturas' })
    expect(row('Abertura Italiana')).toHaveTextContent('2 de 3 variações')
    expect(row('Defesa Siciliana')).toHaveTextContent('1 de 2 variações')
    expect(row('Sistema Londres')).toHaveTextContent('0 de 1 variação')
    // o total do repertório, no cabeçalho
    expect(screen.getByText('3 de 6 variações')).toBeInTheDocument()
  })

  it('OPN-01 as aberturas aparecem na ordem do conteúdo e cada uma leva ao seu treino', async () => {
    const app = await renderApp('/app/aberturas', { content: openingsContent() })
    const list = await screen.findByRole('list', { name: 'Aberturas do repertório' })
    expect(
      within(list)
        .getAllByRole('link')
        .map((link) => link.querySelector('b')?.textContent),
    ).toEqual(['Abertura Italiana', 'Defesa Siciliana', 'Sistema Londres'])

    await app.user.click(row('Defesa Siciliana'))
    expect(app.path()).toBe('/app/aberturas/siciliana')
    expect(await screen.findByRole('heading', { name: 'Defesa Siciliana' })).toBeInTheDocument()
    expect(screen.getByText('Você joga de Pretas')).toBeInTheDocument()
  })

  it('OPN-01 Aberturas entra no hub Treinar e, no desktop, na barra lateral', async () => {
    const app = await renderApp('/app/treinar', { content: openingsContent() })
    await app.user.click(await screen.findByRole('link', { name: 'Aberturas' }))
    expect(app.path()).toBe('/app/aberturas')
    app.unmount()

    mockMatchMedia(WIDE_QUERY, true)
    await renderApp('/app/aberturas', { content: openingsContent() })
    const side = await screen.findByRole('complementary', { name: 'Barra lateral' })
    expect(within(side).getByRole('link', { name: 'Aberturas' })).toHaveAttribute('aria-current', 'page')
  })

  it('OPN-01 o atalho da tela inicial mostra a abertura com variação por ver e leva ao treino dela', async () => {
    const app = await renderApp('/app', {
      content: openingsContent(),
      seed: async (store) => {
        await store.appendEvent('opening.line_completed', { openingId: 'italiana', variationId: 'giuoco-piano' })
      },
    })
    const card = await screen.findByRole('link', { name: /Treinar abertura/ })
    expect(card).toHaveTextContent('Abertura Italiana · 1 de 3 variações')
    await app.user.click(card)
    expect(app.path()).toBe('/app/aberturas/italiana')
  })

  it('OPN-01 com todas as variações de uma abertura vistas, o atalho passa para a seguinte', async () => {
    await renderApp('/app', {
      content: openingsContent(),
      seed: async (store) => {
        for (const variationId of ['giuoco-piano', 'dois-cavalos', 'hungara']) {
          await store.appendEvent('opening.line_completed', { openingId: 'italiana', variationId })
        }
      },
    })
    expect(await screen.findByRole('link', { name: /Treinar abertura/ })).toHaveTextContent(
      'Defesa Siciliana · 0 de 2 variações',
    )
  })

  it('UI-08 se a lista não carrega, a tela mostra o erro com "Tentar de novo" e carrega ao tentar', async () => {
    const api = installFakeApi(openingsContent())
    api.fail('/v1/content/openings', 503)
    const app = await renderApp('/app/aberturas', { api })
    const retry = await screen.findByRole('button', { name: 'Tentar de novo' })
    expect(screen.queryByRole('heading', { name: 'Aberturas' })).not.toBeInTheDocument()

    api.fail('/v1/content/openings', null)
    await app.user.click(retry)
    expect(await screen.findByRole('heading', { name: 'Aberturas' })).toBeInTheDocument()
    expect(row('Abertura Italiana')).toBeInTheDocument()
  })

  it('MAS-08 sem aberturas no conteúdo, o Pip diz o porquê e oferece a trilha', async () => {
    const app = await renderApp('/app/aberturas', { content: content() })
    expect(
      await screen.findByText('Ainda não há aberturas por aqui. Enquanto isso, a trilha tem lições prontas.'),
    ).toHaveAttribute('role', 'status')
    await app.user.click(screen.getByRole('link', { name: 'Ver a trilha' }))
    expect(app.path()).toBe('/app/trilha')
  })
})
