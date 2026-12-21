import { act, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { store } from '../../lib/store'
import { content, installFakeApi, renderApp } from '../../test/harness'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** Só a data é trocada; os temporizadores seguem os de verdade. */
function today(iso: string) {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(iso) })
}

const title = (id: string) => content().lessons[id]?.title ?? id

describe('tela inicial', () => {
  it('PRG-02 a pessoa nova vê a sequência em 0 e a meta de hoje em aberto', async () => {
    await renderApp('/app')
    expect(await screen.findByTestId('streak-count')).toHaveTextContent('0')
    expect(screen.getByText('Meta de hoje: 1 atividade')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Dias com atividade nesta semana: 0 de 7' })).toBeInTheDocument()
  })

  it('PRG-02 depois da primeira atividade do dia a sequência mostra 1 e a meta aparece cumprida', async () => {
    await renderApp('/app')
    await act(async () => {
      await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    })
    expect(screen.getByTestId('streak-count')).toHaveTextContent('1')
    expect(screen.getByText('dia seguido')).toBeInTheDocument()
    expect(screen.getByText('Meta de hoje cumprida')).toBeInTheDocument()

    // outra atividade no mesmo dia não muda a sequência
    await act(async () => {
      await store.appendEvent('lesson.completed', { lessonId: 'o-cavalo' })
    })
    expect(screen.getByTestId('streak-count')).toHaveTextContent('1')
  })

  it('PRG-02 dias seguidos com atividade somam na sequência e aparecem marcados na semana', async () => {
    today('2026-12-16T15:00:00.000Z')
    await renderApp('/app', {
      seed: async (seedStore) => {
        await seedStore.appendEvent('lesson.completed', { lessonId: 'o-peao' })
        vi.setSystemTime(new Date('2026-12-17T15:00:00.000Z'))
        await seedStore.appendEvent('lesson.completed', { lessonId: 'o-cavalo' })
        seedStore.refresh()
      },
    })
    expect(await screen.findByTestId('streak-count')).toHaveTextContent('2')
    expect(screen.getByText('dias seguidos')).toBeInTheDocument()
    // 16 e 17 de dezembro de 2026 são quarta e quinta
    expect(screen.getByRole('img', { name: 'Dias com atividade nesta semana: 2 de 7' })).toBeInTheDocument()
    expect(document.querySelector('.week i[data-date="2026-12-16"]')).toHaveClass('on')
    expect(document.querySelector('.week i[data-date="2026-12-17"]')).toHaveClass('on')
    expect(document.querySelector('.week i[data-date="2026-12-18"]')).not.toHaveClass('on')
  })

  it('PRG-03 depois de um dia inteiro sem atividade, a próxima abertura mostra a sequência em 0', async () => {
    today('2026-12-16T15:00:00.000Z')
    const first = await renderApp('/app', {
      seed: async (seedStore) => {
        await seedStore.appendEvent('lesson.completed', { lessonId: 'o-peao' })
      },
    })
    expect(await screen.findByTestId('streak-count')).toHaveTextContent('1')
    first.unmount()

    // dia 17 passou sem atividade; a pessoa abre o app no dia 18
    vi.setSystemTime(new Date('2026-12-18T15:00:00.000Z'))
    await renderAppKeepingProgress()
    expect(await screen.findByTestId('streak-count')).toHaveTextContent('0')
    expect(screen.getByText('Meta de hoje: 1 atividade')).toBeInTheDocument()
  })

  it('PRG-03 no dia seguinte à última atividade a sequência ainda vale, à espera da atividade de hoje', async () => {
    today('2026-12-16T15:00:00.000Z')
    const first = await renderApp('/app', {
      seed: async (seedStore) => {
        await seedStore.appendEvent('lesson.completed', { lessonId: 'o-peao' })
      },
    })
    first.unmount()
    vi.setSystemTime(new Date('2026-12-17T09:00:00.000Z'))
    await renderAppKeepingProgress()
    expect(await screen.findByTestId('streak-count')).toHaveTextContent('1')
    expect(screen.getByText('Meta de hoje: 1 atividade')).toBeInTheDocument()
  })

  it('UI-08 se a trilha não carrega, o início mostra o erro com "Tentar de novo" no lugar do cartão', async () => {
    const api = installFakeApi()
    api.fail('/v1/content/trail', 503)
    const app = await renderApp('/app', { api })
    const retry = await screen.findByRole('button', { name: 'Tentar de novo' })

    api.fail('/v1/content/trail', null)
    await app.user.click(retry)
    expect(await screen.findByRole('link', { name: /Começar a lição 1/ })).toBeInTheDocument()
  })

  it('LES-02 o cartão da trilha leva à próxima lição disponível', async () => {
    const app = await renderApp('/app')
    const card = await screen.findByRole('link', { name: /Começar a lição 1/ })
    expect(card).toHaveTextContent(`${title('o-peao')} · 3 min`)
    await app.user.click(card)
    expect(app.path()).toBe('/app/licao/o-peao')
  })

  it('LES-03 com uma lição em andamento, o cartão diz em que passo continuar', async () => {
    await renderApp('/app', {
      seed: async (seedStore) => {
        await seedStore.appendEvent('lesson.step_done', { lessonId: 'o-peao', step: 0 })
      },
    })
    const card = await screen.findByRole('link', { name: /Continuar a lição 1/ })
    expect(card).toHaveTextContent(`${title('o-peao')} · passo 2 de 4 · 3 min`)
  })

  it('LES-05 concluída a primeira lição, o cartão passa a oferecer a segunda', async () => {
    await renderApp('/app', {
      seed: async (seedStore) => {
        await seedStore.appendEvent('lesson.completed', { lessonId: 'o-peao' })
      },
    })
    const card = await screen.findByRole('link', { name: /Começar a lição 2/ })
    expect(card).toHaveAttribute('href', '/app/licao/o-cavalo')
    expect(screen.getByText(/Iniciante · 1 de/)).toBeInTheDocument()
  })

  it('MAS-10 o Pip da tela inicial é desenho decorativo e a frase dele está em texto, como status', async () => {
    await renderApp('/app')
    const sentence = await screen.findByText('Que bom ver você por aqui! A primeira lição leva uns 3 minutos.')
    expect(sentence.closest('[role="status"]')).not.toBeNull()
    for (const drawing of document.querySelectorAll('svg.pip')) expect(drawing).toHaveAttribute('aria-hidden', 'true')
  })
})

/** Reabre o app sem zerar o banco do aparelho: é a "próxima abertura" da mesma pessoa. */
async function renderAppKeepingProgress() {
  return renderApp('/app')
}
