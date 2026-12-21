import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineFeature } from '../../app/feature'
import { buildRegistry, registry } from '../../app/registry'
import { renderApp } from '../../test/harness'

afterEach(() => {
  vi.unstubAllGlobals()
})

function Puzzles() {
  return <p data-testid="puzzles-screen" />
}

describe('hub Treinar', () => {
  it('MAS-08 sem nenhum treino registrado, mostra o Pip, uma frase que diz o porquê e uma ação', async () => {
    const withoutTraining = buildRegistry(registry.features.filter((feature) => feature.nav?.group !== 'treinar'))
    const app = await renderApp('/app/treinar', { registry: withoutTraining })
    const sentence = await screen.findByText(
      'Nenhum treino por aqui ainda. Enquanto isso, a trilha tem lições prontas.',
    )
    expect(sentence).toHaveAttribute('role', 'status')
    expect(document.querySelectorAll('svg.pip')).toHaveLength(1)

    const actions = screen.getAllByRole('link', { name: 'Ver a trilha' })
    expect(actions).toHaveLength(1)
    await app.user.click(actions[0] as HTMLElement)
    expect(app.path()).toBe('/app/trilha')
  })

  it('LES-02 uma feature do grupo treinar aparece no hub e na aba Treinar só por se registrar', async () => {
    const puzzles = defineFeature({
      id: 'quebra-cabecas',
      routes: [{ path: '/app/quebra-cabecas', Component: Puzzles }],
      nav: { labelKey: 'treinar.nav', icon: 'puzzle', order: 30, tab: 'treinar', group: 'treinar' },
    })
    const withPuzzles = buildRegistry([
      ...registry.features.filter((feature) => feature.nav?.group !== 'treinar'),
      puzzles,
    ])
    const app = await renderApp('/app/treinar', { registry: withPuzzles })

    // a aba Treinar passa a existir e fica marcada
    const tab = await screen.findByRole('link', { name: 'Treinar', current: 'page' })
    expect(tab).toHaveAttribute('href', '/app/treinar')

    const entries = screen.getAllByRole('link', { name: 'Treinar' }).filter((link) => link !== tab)
    expect(entries).toHaveLength(1)
    await app.user.click(entries[0] as HTMLElement)
    expect(app.path()).toBe('/app/quebra-cabecas')
    expect(screen.getByTestId('puzzles-screen')).toBeInTheDocument()
    // dentro do grupo, a aba Treinar continua marcada
    expect(screen.getByRole('link', { name: 'Treinar', current: 'page' })).toBeInTheDocument()
  })
})
