import { act, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ScriptedTransport, setEngineFactory, UciEngine } from '../../lib/engine'
import { freezeTimers, pieceOn, playMove, renderApp } from '../../test/harness'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

describe('partida: o computador pensa', () => {
  it('AB-45 a resposta instantânea só aparece aos 600 ms, com "pensando" à vista e sem os botões piscarem', async () => {
    setEngineFactory(() => new UciEngine(new ScriptedTransport({ moves: ['e7e5'] })))
    const app = await renderApp('/app/jogar')
    await app.user.click(await screen.findByRole('button', { name: 'Jogar contra o computador' }))
    await app.user.click(screen.getByRole('button', { name: 'Brancas' }))
    await app.user.click(screen.getByRole('button', { name: 'Começar a partida' }))
    await screen.findByRole('grid')

    const user = freezeTimers()
    await playMove(user, 'e2', 'e4')
    // os números são do pedido, não a constante do código
    await advance(500)
    expect(pieceOn('e4')).toBe('wp')
    expect(pieceOn('e5')).toBeNull()
    expect(screen.getByTestId('game-turn')).toHaveTextContent('Computador pensando')
    expect(screen.getByTestId('game-notice')).toHaveTextContent('O computador está pensando…')
    expect(screen.getByRole('button', { name: 'Dica' })).toBeEnabled()

    await advance(99)
    expect(pieceOn('e5')).toBeNull()
    await advance(1)
    expect(pieceOn('e5')).toBe('bp')
    app.unmount()
  })
})
