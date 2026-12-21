import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { store } from '../../lib/store'
import { realContent, renderApp } from '../../test/harness'

afterEach(() => vi.unstubAllGlobals())

const open = () => renderApp('/app/roadmap', { content: realContent() })

describe('tela do roteiro', () => {
  it('RGM-02 RGM-03 mostra as 8 fases, a atual aberta, os critérios de GM e o aviso', async () => {
    await open()
    expect(await screen.findByTestId('roadmap-where')).toHaveTextContent('Fase 1 de 8 · Primeiros passos')
    expect(document.querySelectorAll('.roteiro-fase')).toHaveLength(8)
    expect(screen.getByTestId('roadmap-phase-primeiros-passos')).toHaveAttribute('open')
    expect(screen.getByTestId('roadmap-phase-grande-mestre')).not.toHaveAttribute('open')
    expect(screen.getByText(/não garante título/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'FIDE Handbook B.01, Title Regulations' })).toHaveAttribute(
      'href',
      'https://handbook.fide.com/chapter/B012024',
    )
  })

  it('RGM-04 RGM-06 a meta manual é marcada e desmarcada; a medida não aceita clique', async () => {
    const app = await open()
    const phase = within(await screen.findByTestId('roadmap-phase-primeiros-passos'))
    expect(phase.getByRole('checkbox', { name: /Concluir 12 lições/ })).toBeDisabled()
    const manual = phase.getByRole('checkbox', { name: /sem deixar peça de graça/ })
    await app.user.click(manual)
    await waitFor(() => expect(manual).toBeChecked())
    expect(store.getSnapshot().roadmap.goals).toEqual(['p1-pecas'])
    expect(store.getSnapshot().streak.activeToday).toBe(false)
    await app.user.click(manual)
    await waitFor(() => expect(manual).not.toBeChecked())
  })

  it('RGM-05 o rating informado muda a fase, e pode ser apagado', async () => {
    const app = await open()
    const field = await screen.findByRole('textbox', { name: 'Seu rating FIDE ou de clube' })
    await app.user.type(field, '99{Enter}')
    expect(screen.getByRole('alert')).toHaveTextContent('Use um número de 100 a 3000.')
    await app.user.clear(field)
    await app.user.type(field, '1650{Enter}')
    await waitFor(() => expect(screen.getByTestId('roadmap-where')).toHaveTextContent('Fase 4 de 8 · Rumo aos 2000'))
    // a fase aberta acompanha a fase atual, e a pessoa abre outra pelo resumo
    const first = screen.getByTestId('roadmap-phase-primeiros-passos')
    expect(screen.getByTestId('roadmap-phase-rumo-aos-2000')).toHaveAttribute('open')
    expect(first).not.toHaveAttribute('open')
    await app.user.click(within(first).getByText('Primeiros passos'))
    expect(first).toHaveAttribute('open')
    await app.user.click(screen.getByRole('button', { name: 'Apagar rating' }))
    await waitFor(() => expect(screen.getByTestId('roadmap-where')).toHaveTextContent('Fase 1 de 8'))
  })

  it('RGM-07 o Início leva ao roteiro dizendo a fase', async () => {
    const app = await renderApp('/app', { content: realContent() })
    await app.user.click(await screen.findByRole('link', { name: /Caminho até Grande Mestre.*Fase 1 de 8/ }))
    expect(app.path()).toBe('/app/roadmap')
  })

  it('RGM-08 o roteiro já carregado abre sem rede', async () => {
    const app = await renderApp('/app', { content: realContent() })
    await screen.findByRole('link', { name: /Fase 1 de 8/ })
    app.api.fail('/v1/content/roadmap', 'network')
    await app.user.click(screen.getByRole('link', { name: /Caminho até Grande Mestre/ }))
    expect(await screen.findByTestId('roadmap-where')).toBeInTheDocument()
  })
})
