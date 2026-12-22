import type { GameDoc } from '@pawnly/core'
import { screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ScriptedTransport, setEngineFactory, UciEngine } from '../../lib/engine'
import { store } from '../../lib/store'
import { installFakeApi, pieceOn, renderApp } from '../../test/harness'
import { openingsContent } from '../aberturas/test-fixture'

vi.mock('../trilha/aula/meios', () => ({
  guardarParaSemRede: () => {},
  meiosDoNavegador: { carregar: async () => null, falarNoAparelho: () => null },
}))

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function savedGame(moves: string[], patch: Partial<GameDoc> = {}): GameDoc {
  return {
    gameId: '11111111-1111-4111-8111-111111111111',
    status: 'in_progress',
    level: 1,
    humanColor: 'white',
    allowTakeback: true,
    moves,
    updatedAt: '2026-12-20T12:00:00.000Z',
    ...patch,
  }
}

/** Os lances do Giuoco Piano até 3...Bc5, com a vez das Brancas. */
const GIUOCO = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5']

async function openGame(moves: string[], api = installFakeApi(openingsContent())) {
  // o computador não responde: a posição fica onde o teste a deixou
  setEngineFactory(() => new UciEngine(new ScriptedTransport()))
  const app = await renderApp('/app/jogar', { api, seed: (s) => s.gameDoc.save(savedGame(moves)) })
  await screen.findByRole('grid')
  return app
}

describe('nome da abertura na partida', () => {
  it('AB-29 o nome aparece junto da lista de lances, com a variação quando só uma contém a posição', async () => {
    await openGame(GIUOCO)
    const name = await screen.findByRole('link', { name: 'Abertura Italiana: Giuoco Piano' })
    expect(screen.getByTestId('game-opening')).toContainElement(name)
  })

  it('AB-30 tocar no nome abre a aula daquela abertura, e voltar retoma a partida na mesma posição', async () => {
    const app = await openGame(GIUOCO)
    await app.user.click(await screen.findByRole('link', { name: 'Abertura Italiana: Giuoco Piano' }))
    expect(app.path()).toBe('/app/aberturas/italiana')
    expect(await screen.findByTestId('aula-variacao')).toHaveTextContent('Variação: Giuoco Piano')
    expect((await store.gameDoc.load())?.moves).toEqual(GIUOCO)

    await app.router.navigate('/app/jogar')
    await screen.findByTestId('game-moves')
    await waitFor(() => expect(pieceOn('c4')).toBe('wb'))
    expect(pieceOn('c5')).toBe('bb')
    expect(screen.getByTestId('game-moves')).toHaveAttribute('data-plies', '6')
  })

  it('AB-31 sem o conteúdo de aberturas a partida segue sem nome e sem erro', async () => {
    const api = installFakeApi(openingsContent())
    api.fail('/v1/content/openings/siciliana', 503)
    const app = await openGame(GIUOCO, api)
    await waitFor(() => expect(api.calls.some((c) => c.url.includes('/v1/content/openings/siciliana'))).toBe(true))
    expect(screen.queryByTestId('game-opening')).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(app.path()).toBe('/app/jogar')
    expect(pieceOn('c4')).toBe('wb')
    expect(screen.getByTestId('game-moves')).toHaveAttribute('data-plies', '6')
  })
})
