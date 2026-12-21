import type { Content } from '@pawnly/content'
import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { content, installFakeApi, realContent, renderApp } from '../../test/harness'
import { isIconName } from '../../ui'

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

/** O conteúdo fixo com uma lição em cada um dos três níveis. */
function threeLevels(): Content {
  const fixed = content()
  const [first, second, third] = fixed.trail.levels
  if (!first || !second || !third) throw new Error('o conteúdo fixo perdeu um nível')
  return {
    ...fixed,
    trail: {
      levels: [
        { ...first, lessons: ['o-peao'] },
        { ...second, lessons: ['o-cavalo'] },
        { ...third, lessons: ['a-torre'] },
      ],
    },
  }
}

function row(id: string): HTMLElement {
  const found = screen.getByText(title(id), { selector: '.les b' }).closest('.les')
  if (!(found instanceof HTMLElement)) throw new Error(`a lição ${id} não está na trilha`)
  return found
}

describe('tela da trilha: três níveis', () => {
  it('LES-01 a trilha mostra os três níveis, na ordem, e cada lição com título, minutos e estado', async () => {
    await renderApp('/app/trilha', {
      content: threeLevels(),
      seed: async (store) => {
        await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
      },
    })
    await screen.findByRole('region', { name: /Iniciante/ })
    const levels = screen.getAllByRole('region').map((region) => within(region).getByRole('heading').textContent)
    expect(levels).toEqual([
      expect.stringContaining('Iniciante'),
      expect.stringContaining('Intermediário'),
      expect.stringContaining('Avançado'),
    ])

    // concluída, disponível e bloqueada: as três mostram o título, os minutos e o estado
    expect(within(screen.getByRole('region', { name: /Iniciante/ })).getByRole('link')).toHaveTextContent(
      `${title('o-peao')}3 min · concluída`,
    )
    expect(within(screen.getByRole('region', { name: /Intermediário/ })).getByRole('link')).toHaveTextContent(
      `${title('o-cavalo')}4 min · disponível`,
    )
    expect(within(screen.getByRole('region', { name: /Avançado/ })).getByRole('button')).toHaveTextContent(
      `${title('a-torre')}Conclua "${title('o-cavalo')}" antes · 5 min`,
    )
  })

  it('LES-01 a lição bloqueada que está mais longe mostra os minutos e o estado "bloqueada"', async () => {
    await renderApp('/app/trilha')
    await screen.findByRole('region', { name: /Iniciante/ })
    expect(row('a-torre')).toHaveTextContent(`${title('a-torre')}5 min · bloqueada`)
    expect(row('a-torre')).toHaveClass('lock')
    // a disponível e a concluída não levam a marca de bloqueio
    expect(row('o-peao')).not.toHaveClass('lock')
  })

  it('LES-01 cada nível mostra o progresso dele, e o nível em que a pessoa ainda não entrou aparece bloqueado', async () => {
    await renderApp('/app/trilha', {
      seed: async (store) => {
        await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
      },
    })
    const first = await screen.findByRole('region', { name: /Iniciante/ })
    expect(within(first).getByRole('heading')).toHaveTextContent('Iniciante1 de 2')
    expect(within(screen.getByRole('region', { name: /Intermediário/ })).getByRole('heading')).toHaveTextContent(
      'IntermediárioBloqueado',
    )
  })

  it('LES-01 concluído o nível anterior, o seguinte deixa de estar bloqueado e mostra a contagem', async () => {
    await renderApp('/app/trilha', {
      seed: async (store) => {
        await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
        await store.appendEvent('lesson.completed', { lessonId: 'o-cavalo' })
      },
    })
    const second = await screen.findByRole('region', { name: /Intermediário/ })
    expect(within(second).getByRole('heading')).toHaveTextContent('Intermediário0 de 1')
    expect(within(second).getByRole('link')).toHaveTextContent('5 min · disponível')
    expect(within(screen.getByRole('region', { name: /Iniciante/ })).getByRole('heading')).toHaveTextContent(
      'Iniciante2 de 2',
    )
  })

  it('LES-01 o cabeçalho mostra o nível em que a pessoa está, e o último quando a trilha acabou', async () => {
    const first = await renderApp('/app/trilha')
    await screen.findByRole('region', { name: /Iniciante/ })
    expect(document.querySelector('.ah .pill')).toHaveTextContent('Iniciante')
    first.unmount()

    await renderApp('/app/trilha', {
      seed: async (store) => {
        for (const lessonId of ['o-peao', 'o-cavalo', 'a-torre'])
          await store.appendEvent('lesson.completed', { lessonId })
      },
    })
    await screen.findByRole('region', { name: /Iniciante/ })
    expect(document.querySelector('.ah .pill')).toHaveTextContent('Intermediário')
    expect(screen.getByText('3 de 3 lições')).toBeInTheDocument()
  })

  it('LES-01 todo ícone de lição do conteúdo de verdade existe no kit', () => {
    const unknown = Object.values(realContent().lessons)
      .filter((lesson) => !isIconName(lesson.icon))
      .map((lesson) => `${lesson.id}: ${lesson.icon}`)
    expect(unknown).toEqual([])
  })
})

describe('tela da trilha: lição bloqueada', () => {
  it('LES-06 tocar numa lição bloqueada mostra qual lição precisa ser concluída antes', async () => {
    const app = await renderApp('/app/trilha')
    await screen.findByRole('region', { name: /Iniciante/ })
    const locked = screen.getByRole('button', { name: new RegExp(title('a-torre')) })
    expect(locked).not.toHaveTextContent(title('o-cavalo'))

    await app.user.click(locked)

    expect(locked).toHaveTextContent(`Conclua "${title('o-cavalo')}" antes`)
    expect(screen.getByText(`Para abrir "${title('a-torre')}", conclua "${title('o-cavalo')}" antes.`)).toHaveAttribute(
      'role',
      'status',
    )
    // a lição não abre: a pessoa continua na trilha
    expect(app.path()).toBe('/app/trilha')
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
  })

  it('LES-06 a lição logo depois da atual já mostra o que falta, e tocar nela diz o mesmo sem abrir a lição', async () => {
    const app = await renderApp('/app/trilha')
    await screen.findByRole('region', { name: /Iniciante/ })
    const next = screen.getByRole('button', { name: new RegExp(title('o-cavalo')) })
    expect(next).toHaveTextContent(`Conclua "${title('o-peao')}" antes`)

    await app.user.click(next)

    expect(screen.getByRole('status')).toHaveTextContent(
      `Para abrir "${title('o-cavalo')}", conclua "${title('o-peao')}" antes.`,
    )
    expect(app.path()).toBe('/app/trilha')
  })

  it('LES-06 pelo teclado, Enter na lição bloqueada também mostra qual lição vem antes', async () => {
    const app = await renderApp('/app/trilha')
    await screen.findByRole('region', { name: /Iniciante/ })
    const locked = screen.getByRole('button', { name: new RegExp(title('a-torre')) })
    locked.focus()
    await app.user.keyboard('{Enter}')
    expect(locked).toHaveTextContent(`Conclua "${title('o-cavalo')}" antes`)
  })

  it('LES-06 cada lição tocada diz a sua: a frase acompanha a última, e as linhas guardam o que foi mostrado', async () => {
    const app = await renderApp('/app/trilha', { content: { ...content(), trail: oneLevel() } })
    await screen.findByRole('region', { name: /Iniciante/ })
    await app.user.click(row('a-torre'))
    await app.user.click(row('o-cavalo'))

    expect(screen.getByRole('status')).toHaveTextContent(
      `Para abrir "${title('o-cavalo')}", conclua "${title('o-peao')}" antes.`,
    )
    expect(row('a-torre')).toHaveTextContent(`Conclua "${title('o-cavalo')}" antes`)
    expect(row('o-cavalo')).toHaveTextContent(`Conclua "${title('o-peao')}" antes`)
  })
})

/** As três lições do conteúdo fixo num nível só, para ter duas bloqueadas seguidas. */
function oneLevel(): Content['trail'] {
  const [first, second, third] = content().trail.levels
  if (!first || !second || !third) throw new Error('o conteúdo fixo perdeu um nível')
  return {
    levels: [
      { ...first, lessons: ['o-peao', 'o-cavalo', 'a-torre'] },
      { ...second, lessons: [] },
      { ...third, lessons: [] },
    ],
  }
}
