import { act, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { content, playMove, renderApp } from '../../test/harness'
import { type ServiceWorkerHandle, watchUpdates } from './update'

/** O service worker visto pela página: avisa que há versão esperando e que uma versão assumiu. */
function fakeServiceWorker() {
  const listeners: Record<'waiting' | 'controlling', (() => void)[]> = { waiting: [], controlling: [] }
  const state = { toldToTakeOver: 0, reloads: 0 }
  const handle: ServiceWorkerHandle = {
    addEventListener: (type, listener) => listeners[type].push(listener),
    messageSkipWaiting: () => {
      state.toldToTakeOver++
    },
  }
  watchUpdates(handle, () => {
    state.reloads++
  })
  const emit = (type: 'waiting' | 'controlling') =>
    act(() => {
      for (const listener of listeners[type]) listener()
    })
  return {
    state,
    /** Uma versão nova terminou de baixar e espera. */
    newVersionWaiting: () => emit('waiting'),
    /** Um service worker assumiu a página. */
    takesControl: () => emit('controlling'),
  }
}

const updateButton = () => screen.queryByRole('button', { name: 'Atualizar' })

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('aviso de versão nova', () => {
  it('PWA-05 sem versão nova, o app não oferece "Atualizar"', async () => {
    fakeServiceWorker()
    await renderApp('/app')
    await screen.findByRole('link', { name: 'Trilha' })
    expect(updateButton()).toBeNull()
  })

  it('PWA-05 com uma versão nova esperando, o app oferece "Atualizar"', async () => {
    const sw = fakeServiceWorker()
    await renderApp('/app')
    sw.newVersionWaiting()

    expect(screen.getByRole('button', { name: 'Atualizar' })).toBeEnabled()
    expect(screen.getByText('Tem uma versão nova do Pawnly.')).toHaveAttribute('role', 'status')
  })

  it('PWA-05 a oferta não interrompe: nada recarrega e a lição em andamento segue no mesmo passo', async () => {
    const lesson = content().lessons['o-peao']
    if (!lesson) throw new Error('a lição o-peao saiu do conteúdo')
    const total = lesson.steps.length
    const sw = fakeServiceWorker()
    const app = await renderApp('/app/licao/o-peao')
    await screen.findByRole('grid')
    await playMove(app.user, 'e2', 'e4')
    await screen.findByText(`Passo 2 de ${total}`)

    sw.newVersionWaiting()

    expect(screen.getByRole('button', { name: 'Atualizar' })).toBeInTheDocument()
    expect(sw.state.reloads).toBe(0)
    expect(sw.state.toldToTakeOver).toBe(0)
    expect(screen.getByText(`Passo 2 de ${total}`)).toBeInTheDocument()

    // a pessoa continua jogando com o aviso na tela
    await playMove(app.user, 'e4', 'e5')
    await screen.findByText(`Passo 3 de ${total}`)
    expect(sw.state.reloads).toBe(0)
    expect(sw.state.toldToTakeOver).toBe(0)
  })

  it('PWA-05 a troca só acontece no clique em "Atualizar": a versão nova assume e a página recarrega uma vez', async () => {
    const sw = fakeServiceWorker()
    const app = await renderApp('/app')
    sw.newVersionWaiting()

    await app.user.click(screen.getByRole('button', { name: 'Atualizar' }))
    expect(sw.state.toldToTakeOver).toBe(1)
    // a página espera a versão nova assumir antes de recarregar
    expect(sw.state.reloads).toBe(0)

    sw.takesControl()
    expect(sw.state.reloads).toBe(1)
  })

  it('PWA-05 o service worker assumir sem a pessoa pedir não recarrega a página', async () => {
    const sw = fakeServiceWorker()
    await renderApp('/app')

    // primeira instalação: ele assume a página aberta e nada muda na tela
    sw.takesControl()
    expect(sw.state.reloads).toBe(0)
    expect(updateButton()).toBeNull()
  })

  it('PWA-05 quando outra aba já fez a troca, "Atualizar" continua na tela e só recarrega esta', async () => {
    const sw = fakeServiceWorker()
    const app = await renderApp('/app')
    sw.newVersionWaiting()

    // a pessoa clicou em "Atualizar" em outra aba: a versão nova assumiu aqui também
    sw.takesControl()
    expect(sw.state.reloads).toBe(0)

    await app.user.click(screen.getByRole('button', { name: 'Atualizar' }))
    expect(sw.state.reloads).toBe(1)
    expect(sw.state.toldToTakeOver).toBe(0)
  })
})
