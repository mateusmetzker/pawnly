import type { Puzzle } from '@pawnly/core'
import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { type EngineScript, ScriptedTransport, setEngineFactory, UciEngine } from '../lib/engine'
import { content, installFakeApi, playMove, renderApp, typeMove } from '../test/harness'
import { play } from './sound'

vi.mock('./sound', async (original) => ({ ...(await original<typeof import('./sound')>()), play: vi.fn() }))

/** Os sons pedidos pelas telas, na ordem. */
const heard = () => vi.mocked(play).mock.calls.map(([sound]) => sound)

afterEach(() => vi.mocked(play).mockClear())

function engine(script: EngineScript) {
  setEngineFactory(() => new UciEngine(new ScriptedTransport(script)))
}

async function startGame(color: 'Brancas' | 'Pretas' = 'Brancas') {
  const app = await renderApp('/app/jogar')
  await app.user.click(await screen.findByRole('button', { name: 'Jogar contra o computador' }))
  await app.user.click(screen.getByRole('button', { name: color }))
  await app.user.click(screen.getByRole('button', { name: 'Começar a partida' }))
  await screen.findByRole('grid')
  return app
}

async function reply(plies: number) {
  await vi.waitFor(() => expect(screen.getByTestId('game-moves')).toHaveAttribute('data-plies', String(plies)), {
    timeout: 3000,
  })
}

describe('SOM-04 a partida contra o computador', () => {
  it('toca o início, um som por lance dos dois lados e a derrota no lugar do mate', async () => {
    engine({ moves: ['e7e5', 'd8h4'] })
    const app = await startGame()
    expect(heard()).toEqual(['inicio'])
    await playMove(app.user, 'f2', 'f3')
    await reply(2)
    await playMove(app.user, 'g2', 'g4')
    await screen.findByTestId('game-result', undefined, { timeout: 3000 })
    expect(heard()).toEqual(['inicio', 'lance', 'lance', 'lance', 'derrota'])
  })

  it('lance ilegal, no tabuleiro ou digitado, toca o ilegal; desistir toca a derrota', async () => {
    engine({ moves: ['e7e5'] })
    const app = await startGame()
    await playMove(app.user, 'e2', 'e5')
    await typeMove(app.user, 'e5')
    expect(heard()).toEqual(['inicio', 'ilegal', 'ilegal'])
    await app.user.click(screen.getByRole('button', { name: 'Desistir' }))
    await app.user.click(screen.getByRole('button', { name: 'Sim' }))
    await screen.findByTestId('game-result')
    expect(heard()).toEqual(['inicio', 'ilegal', 'ilegal', 'derrota'])
  })
})

describe('SOM-05 quebra-cabeças e aulas', () => {
  const mate: Puzzle = {
    id: 'corredor',
    fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
    lastMove: 'h8g8',
    solution: ['a1a8'],
    rating: 600,
    goal: { type: 'mate', moves: 1 },
    themes: ['mate'],
    source: 'lichess',
    sourceUrl: 'https://lichess.org/training/corredor',
    license: 'CC0-1.0',
  }

  it('o quebra-cabeça toca o início e, resolvido, só a vitória', async () => {
    const api = installFakeApi()
    api.respond('GET /v1/puzzles/next', 200, { puzzles: [mate] })
    const app = await renderApp('/app/quebra-cabecas', { api })
    await screen.findByRole('grid')
    expect(heard()).toEqual(['inicio'])
    await playMove(app.user, 'a1', 'a8')
    expect(heard()).toEqual(['inicio', 'vitoria'])
  })

  it('a lição toca o som de cada passo e a vitória no lance que a conclui', async () => {
    const lesson = content().lessons['o-peao']
    if (!lesson) throw new Error('a lição o-peao saiu do conteúdo')
    const app = await renderApp('/app/licao/o-peao')
    await screen.findByRole('grid')
    for (const [index, step] of lesson.steps.entries()) {
      await screen.findByText(`Passo ${index + 1} de ${lesson.steps.length}`, undefined, { timeout: 3000 })
      const uci = step.expected[0] ?? ''
      await playMove(app.user, uci.slice(0, 2), uci.slice(2, 4))
      if (uci.length === 5) await app.user.click(await screen.findByRole('button', { name: 'Dama' }))
    }
    await screen.findByRole('heading', { name: 'Lição concluída' }, { timeout: 3000 })
    // o terceiro passo é a captura; o último, a promoção que conclui
    expect(heard()).toEqual(['lance', 'lance', 'captura', 'vitoria'])
  })
})
