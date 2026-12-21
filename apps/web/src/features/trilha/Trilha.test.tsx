import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { content, installFakeApi, renderApp } from '../../test/harness'

afterEach(() => {
  vi.unstubAllGlobals()
})

const title = (id: string) => content().lessons[id]?.title ?? id

describe('tela da trilha', () => {
  it('LES-05 a pessoa nova vê a primeira lição disponível e a segunda bloqueada, dizendo qual vem antes', async () => {
    await renderApp('/app/trilha')
    const first = await screen.findByRole('link', { name: new RegExp(title('o-peao')) })
    expect(first).toHaveAttribute('href', '/app/licao/o-peao')
    expect(first).toHaveTextContent('3 min · disponível')

    // a bloqueada não é link e diz o que falta
    expect(screen.queryByRole('link', { name: new RegExp(title('o-cavalo')) })).not.toBeInTheDocument()
    const locked = screen.getByText(title('o-cavalo')).closest('.les')
    expect(locked).toHaveTextContent(`Conclua "${title('o-peao')}" antes`)
  })

  it('LES-05 depois de concluir a primeira lição, a segunda aparece liberada e a contagem sobe', async () => {
    await renderApp('/app/trilha', {
      seed: async (store) => {
        await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
      },
    })
    const done = await screen.findByRole('link', { name: new RegExp(title('o-peao')) })
    expect(done).toHaveTextContent('3 min · concluída')
    const next = screen.getByRole('link', { name: new RegExp(title('o-cavalo')) })
    expect(next).toHaveAttribute('href', '/app/licao/o-cavalo')
    expect(next).toHaveTextContent('4 min · disponível')

    const total = Object.keys(content().lessons).length
    expect(screen.getByText(`1 de ${total} lições`)).toBeInTheDocument()
    // 1 de 3 lições: a barra e o número mostram 33%
    expect(screen.getByRole('progressbar', { name: 'Progresso da trilha' })).toHaveAttribute('aria-valuenow', '33')
    expect(screen.getByText('33%')).toBeInTheDocument()
  })

  it('LES-03 a lição em andamento mostra em que passo parou', async () => {
    await renderApp('/app/trilha', {
      seed: async (store) => {
        await store.appendEvent('lesson.step_done', { lessonId: 'o-peao', step: 0 })
      },
    })
    const row = await screen.findByRole('link', { name: new RegExp(title('o-peao')) })
    expect(row).toHaveTextContent('3 min · passo 2 de 4')
  })

  it('LES-02 tocar numa lição disponível abre a lição', async () => {
    const app = await renderApp('/app/trilha')
    await app.user.click(await screen.findByRole('link', { name: new RegExp(title('o-peao')) }))
    expect(app.path()).toBe('/app/licao/o-peao')
    expect(await screen.findByRole('grid')).toBeInTheDocument()
  })

  it('LES-02 enquanto a trilha carrega aparece o estado de carga, e a falha oferece "Tentar de novo"', async () => {
    const api = installFakeApi()
    api.fail('/v1/content/trail', 503)
    const app = await renderApp('/app/trilha', { api })
    const retry = await screen.findByRole('button', { name: 'Tentar de novo' })
    expect(screen.queryByText(title('o-peao'))).not.toBeInTheDocument()

    api.fail('/v1/content/trail', null)
    await app.user.click(retry)
    expect(await screen.findByRole('link', { name: new RegExp(title('o-peao')) })).toBeInTheDocument()
  })

  it('LES-05 a trilha lista as lições dentro do nível delas, na ordem do conteúdo', async () => {
    await renderApp('/app/trilha')
    const level = await screen.findByRole('region', { name: /Iniciante/ })
    const titles = within(level)
      .getAllByText(/./, { selector: '.les b' })
      .map((node) => node.textContent)
    expect(titles.slice(0, 2)).toEqual([title('o-peao'), title('o-cavalo')])
  })
})
