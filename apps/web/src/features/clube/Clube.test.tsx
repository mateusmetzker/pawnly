import { dailyPuzzle, positionFromFen, turnOf } from '@pawnly/core'
import { act, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { store } from '../../lib/store'
import { renderApp } from '../../test/harness'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const FEN = '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1'
const mistake = { source: 'lesson' as const, refId: 'o-peao', step: 0, fen: FEN, expected: ['e2e4'] }

async function typeMove(user: Awaited<ReturnType<typeof renderApp>>['user'], move: string) {
  await user.type(screen.getByRole('textbox'), `${move}{Enter}`)
}

describe('telas do clube', () => {
  it('CLB-08 o lance do dia é resolvido no próprio app e o Início passa a dizer "Resolvido hoje"', async () => {
    const app = await renderApp('/app/lance')
    const puzzle = dailyPuzzle(store.getSnapshot().today)
    const opened = positionFromFen(puzzle.fen)
    expect(opened.ok && turnOf(opened.pos)).toBeTruthy()

    await typeMove(app.user, puzzle.solution)

    expect(await screen.findByText(/Mate! Resolvido em/)).toBeInTheDocument()
    expect(store.getSnapshot().daily).toEqual({ done: true })
    await app.user.click(screen.getByRole('link', { name: 'Voltar ao início' }))
    expect(await screen.findByText('Resolvido hoje')).toBeInTheDocument()
  })

  it('CLB-09 a revisão vencida aparece no Início, e acertar de primeira a adia', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-16T15:00:00.000Z') })
    const app = await renderApp('/app', {
      seed: async (seedStore) => {
        await seedStore.appendEvent('mistake.made', mistake)
        vi.setSystemTime(new Date('2026-12-18T15:00:00.000Z'))
        seedStore.refresh()
      },
    })
    await app.user.click(await screen.findByRole('link', { name: /1 posição para rever/ }))
    await typeMove(app.user, 'e2e4')
    await app.user.click(await screen.findByRole('button', { name: 'Seguir' }))

    expect(await screen.findByText('Nada para rever hoje. Volte depois!')).toBeInTheDocument()
    expect(store.getSnapshot().review).toMatchObject([{ box: 1, due: '2026-12-25' }])
  })

  it('CLB-10 o caderno cola uma figurinha por lição concluída e mostra o Pip da fase', async () => {
    await renderApp('/app/caderno')
    expect(await screen.findByText('0 de 3 figurinhas')).toBeInTheDocument()
    await act(async () => {
      await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    })
    expect(screen.getByText('1 de 3 figurinhas')).toBeInTheDocument()
    expect(document.querySelectorAll('.album li.tem')).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Peão', pressed: true })).toBeInTheDocument()
  })
})
