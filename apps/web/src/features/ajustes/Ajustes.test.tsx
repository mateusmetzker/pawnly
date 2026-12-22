import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { content, playMove, renderApp } from '../../test/harness'
import { mockMatchMedia } from '../../test/setup'

afterEach(() => {
  vi.unstubAllGlobals()
})

const root = document.documentElement
const SAMPLE = 'Oi, eu sou o Pip! Com ou sem o meu desenho, as dicas chegam do mesmo jeito.'

describe('tela de ajustes: tema', () => {
  it('UI-02 por padrão o tema é o do sistema', async () => {
    await renderApp('/app/ajustes')
    expect(await screen.findByRole('button', { name: 'Automático' })).toHaveAttribute('aria-pressed', 'true')
    expect(root.hasAttribute('data-theme')).toBe(false)
  })

  it('UI-02 a pessoa troca para o tema escuro e depois para o claro', async () => {
    const app = await renderApp('/app/ajustes')
    await app.user.click(await screen.findByRole('button', { name: 'Escuro' }))
    expect(root.getAttribute('data-theme')).toBe('dark')
    expect(screen.getByRole('button', { name: 'Escuro' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Automático' })).toHaveAttribute('aria-pressed', 'false')

    await app.user.click(screen.getByRole('button', { name: 'Claro' }))
    expect(root.getAttribute('data-theme')).toBe('light')
  })

  it('UI-02 a escolha continua valendo quando o app é aberto de novo, mesmo com o sistema no outro tema', async () => {
    const first = await renderApp('/app/ajustes')
    await first.user.click(await screen.findByRole('button', { name: 'Claro' }))
    first.unmount()
    root.removeAttribute('data-theme')

    mockMatchMedia('(prefers-color-scheme: dark)', true)
    await renderApp('/app/ajustes')
    expect(await screen.findByRole('button', { name: 'Claro' })).toHaveAttribute('aria-pressed', 'true')
    expect(root.getAttribute('data-theme')).toBe('light')
  })

  it('AB-40 o tema oferece Claro, Escuro e Automático, com o Automático de padrão', async () => {
    await renderApp('/app/ajustes')
    const auto = await screen.findByRole('button', { name: 'Automático' })
    expect(auto).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Claro' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Escuro' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('UI-02 voltar para "Automático" devolve o tema ao aparelho', async () => {
    const app = await renderApp('/app/ajustes')
    await app.user.click(await screen.findByRole('button', { name: 'Escuro' }))
    await app.user.click(screen.getByRole('button', { name: 'Automático' }))
    expect(root.hasAttribute('data-theme')).toBe(false)
  })
})

describe('tela de ajustes: mostrar o Pip', () => {
  it('MAS-13 desligar "Mostrar o Pip" esconde o desenho e mantém a frase em texto', async () => {
    const app = await renderApp('/app/ajustes')
    const toggle = await screen.findByRole('switch', { name: /Mostrar o Pip/ })
    expect(toggle).toBeChecked()
    expect(document.querySelectorAll('svg.pip').length).toBeGreaterThan(0)
    expect(screen.getByText(SAMPLE)).toBeInTheDocument()

    await app.user.click(toggle)

    expect(toggle).not.toBeChecked()
    expect(document.querySelectorAll('svg.pip')).toHaveLength(0)
    expect(screen.getByText(SAMPLE)).toBeInTheDocument()
    expect(screen.getByText(SAMPLE).closest('[role="status"]')).not.toBeNull()

    await app.user.click(toggle)
    expect(document.querySelectorAll('svg.pip').length).toBeGreaterThan(0)
  })

  it('MAS-13 com o Pip desligado, a dica da lição continua aparecendo em texto, sem desenho', async () => {
    const app = await renderApp('/app/ajustes')
    await app.user.click(await screen.findByRole('switch', { name: /Mostrar o Pip/ }))
    app.unmount()

    const lesson = await renderApp('/app/licao/o-peao')
    await screen.findByRole('grid')
    await playMove(lesson.user, 'e2', 'e3')
    const hint = content().lessons['o-peao']?.steps[0]?.hint ?? ''
    expect(screen.getByText(hint)).toBeInTheDocument()
    expect(document.querySelectorAll('svg.pip')).toHaveLength(0)
  })

  it('MAS-13 o ajuste vale na próxima abertura do app', async () => {
    const first = await renderApp('/app/ajustes')
    await first.user.click(await screen.findByRole('switch', { name: /Mostrar o Pip/ }))
    first.unmount()

    await renderApp('/app')
    expect(
      await screen.findByText('Que bom ver você por aqui! A primeira lição leva uns 3 minutos.'),
    ).toBeInTheDocument()
    expect(document.querySelectorAll('svg.pip')).toHaveLength(0)
  })
})
