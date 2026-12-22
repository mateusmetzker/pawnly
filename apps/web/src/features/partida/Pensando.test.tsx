import { CPU_MIN_THINK_MS } from '@pawnly/core'
import { screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ScriptedTransport, setEngineFactory, UciEngine } from '../../lib/engine'
import { pieceOn, playMove, renderApp } from '../../test/harness'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('partida: o computador pensa', () => {
  it('AB-45 a resposta instantânea só aparece depois de 600 ms, sem os botões piscarem', async () => {
    setEngineFactory(() => new UciEngine(new ScriptedTransport({ moves: ['e7e5'] })))
    const app = await renderApp('/app/jogar')
    await app.user.click(await screen.findByRole('button', { name: 'Jogar contra o computador' }))
    await app.user.click(screen.getByRole('button', { name: 'Brancas' }))
    await app.user.click(screen.getByRole('button', { name: 'Começar a partida' }))
    await screen.findByRole('grid')

    await playMove(app.user, 'e2', 'e4')
    const played = performance.now()
    await new Promise((resolve) => setTimeout(resolve, CPU_MIN_THINK_MS / 2))
    expect(pieceOn('e4')).toBe('wp')
    expect(pieceOn('e5')).toBeNull()
    expect(screen.getByRole('button', { name: 'Dica' })).toBeEnabled()

    await waitFor(() => expect(pieceOn('e5')).toBe('bp'), { timeout: 3000 })
    expect(performance.now() - played).toBeGreaterThanOrEqual(CPU_MIN_THINK_MS - 100)
  })
})
