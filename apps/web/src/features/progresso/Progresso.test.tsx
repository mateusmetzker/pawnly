import type { Content } from '@pawnly/content'
import { emptyProgressState, type ProgressState, ratingDelta, toneProblem } from '@pawnly/core'
import { act, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { store } from '../../lib/store'
import { content, installFakeApi, realContent, renderApp } from '../../test/harness'
import { mockMatchMedia } from '../../test/setup'
import { WIDE_QUERY } from '../../ui'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

type SeedStore = typeof store

/** Só a data é trocada; os temporizadores seguem os de verdade. */
function today(day: string) {
  vi.useFakeTimers({ toFake: ['Date'], now: at(day) })
}

function at(day: string): Date {
  return new Date(`${day}T15:00:00.000Z`)
}

/** Uma atividade concluída em cada dia dado (um quebra-cabeça resolvido com dica: conta o dia e não mexe no rating). */
async function activeOn(seedStore: SeedStore, days: string[]) {
  for (const day of days) {
    vi.setSystemTime(at(day))
    await seedStore.appendEvent('puzzle.solved', {
      puzzleId: `dia-${day}`,
      puzzleRating: 600,
      misses: 0,
      hintUsed: true,
    })
  }
}

/**
 * Abre o aparelho como uma conta cujo progresso veio do servidor: é o estado que o sync
 * entrega (`store.applySync`), com os números que o teste quer ver na tela.
 */
async function withServerState(seedStore: SeedStore, patch: Partial<ProgressState>) {
  await seedStore.open('u-11111111-1111-4111-8111-111111111111')
  await seedStore.applySync({ accepted: [], rejected: [], state: { ...emptyProgressState(), ...patch } })
}

function variation(id: string, name: string): Content['openings'][number]['variations'][number] {
  const voz = '000000000000'
  return {
    id,
    name,
    weight: 1,
    tip: 'uma linha clássica',
    keyIdeas: ['Ocupar o centro', 'Desenvolver as peças'],
    reviewedBy: 'revisão automática',
    line: [
      { san: 'e4', why: 'O peão vai a e4 e ocupa o centro.', voz },
      { san: 'e5', why: 'As Pretas respondem em e5 e disputam o centro.', voz },
    ],
    aula: { abre: { texto: 'Veja a linha.', voz, cenas: [] }, ideias: [{ texto: 'Ideia.', voz, cenas: [] }] },
  }
}

/** O conteúdo fixo dos testes mais duas aberturas, com três variações ao todo. */
function withOpenings(): Content {
  return {
    ...content(),
    openings: [
      {
        id: 'italiana',
        name: 'Abertura Italiana',
        color: 'white',
        level: 'Iniciante',
        summary: 'Desenvolve rápido e mira f7.',
        variations: [variation('giuoco-piano', 'Giuoco Piano'), variation('dois-cavalos', 'Dois Cavalos')],
      },
      {
        id: 'siciliana',
        name: 'Defesa Siciliana',
        color: 'black',
        level: 'Intermediário',
        summary: 'As Pretas lutam pelo centro pelo flanco.',
        variations: [variation('najdorf', 'Najdorf')],
      },
    ],
  }
}

function card(title: string): HTMLElement {
  const found = screen.getByRole('heading', { name: title }).closest('.card')
  if (!(found instanceof HTMLElement)) throw new Error(`não há o cartão ${title} na tela`)
  return found
}

function main(): HTMLElement {
  return screen.getByRole('main')
}

const EMPTY = 'Ainda não tem nada por aqui, e o primeiro lance é sempre o mais fácil.'
const SLEEPY = 'Hoje ainda não teve lance. Uma lição curtinha e a sequência segue.'
const ACTIVE = 'Hoje já teve lance e o dia está contado. Bom trabalho!'

describe('tela de progresso: o que PRG-04 pede', () => {
  it('PRG-04 mostra a sequência de dias e os dias ativos da semana atual, de segunda a domingo', async () => {
    today('2026-12-16')
    await renderApp('/app/progresso', {
      seed: async (seedStore) => {
        // 16 e 17 de dezembro de 2026 são quarta e quinta
        await activeOn(seedStore, ['2026-12-16', '2026-12-17'])
        seedStore.refresh()
      },
    })

    expect(await screen.findByTestId('progress-streak')).toHaveTextContent(/^2$/)
    expect(screen.getByTestId('progress-streak-label')).toHaveTextContent(/^dias seguidos/)
    const week = screen.getByRole('img', { name: 'Dias com atividade nesta semana: 2 de 7' })
    const days = [...week.querySelectorAll('i')].map((day) => [
      day.getAttribute('data-date'),
      day.classList.contains('on'),
    ])
    expect(days).toEqual([
      ['2026-12-14', false],
      ['2026-12-15', false],
      ['2026-12-16', true],
      ['2026-12-17', true],
      ['2026-12-18', false],
      ['2026-12-19', false],
      ['2026-12-20', false],
    ])
    expect(week).toHaveTextContent('STQQSSD')
  })

  it('PRG-04 a sequência some da conta depois de um dia inteiro sem atividade, e a semana mantém os dias feitos', async () => {
    today('2026-12-14')
    await renderApp('/app/progresso', {
      seed: async (seedStore) => {
        await activeOn(seedStore, ['2026-12-14', '2026-12-15'])
        // dia 16 sem atividade; a pessoa abre no dia 17
        vi.setSystemTime(at('2026-12-17'))
        seedStore.refresh()
      },
    })

    expect(await screen.findByTestId('progress-streak')).toHaveTextContent(/^0$/)
    expect(screen.getByRole('img', { name: 'Dias com atividade nesta semana: 2 de 7' })).toBeInTheDocument()
  })

  it('PRG-04 mostra as lições concluídas de total', async () => {
    await renderApp('/app/progresso', {
      seed: async (seedStore) => {
        await seedStore.appendEvent('lesson.completed', { lessonId: 'o-peao' })
      },
    })

    await waitFor(() => expect(screen.getByTestId('progress-lessons')).toHaveTextContent(/^1 de 3$/))
    expect(within(card('Lições')).getByRole('progressbar', { name: 'Lições concluídas' })).toHaveAttribute(
      'aria-valuenow',
      '33',
    )
  })

  it('PRG-04 uma lição só começada não conta como concluída', async () => {
    await renderApp('/app/progresso', {
      seed: async (seedStore) => {
        await seedStore.appendEvent('lesson.completed', { lessonId: 'o-peao' })
        await seedStore.appendEvent('lesson.step_done', { lessonId: 'o-cavalo', step: 0 })
      },
    })

    await waitFor(() => expect(screen.getByTestId('progress-lessons')).toHaveTextContent(/^1 de 3$/))
  })

  it('PRG-04 mostra o rating de quebra-cabeças da pessoa', async () => {
    today('2026-12-16')
    await renderApp('/app/progresso', {
      seed: (seedStore) =>
        withServerState(seedStore, {
          events: 4,
          activeDates: ['2026-12-16'],
          puzzles: {
            rating: 640,
            solved: { a: 'clean', b: 'clean', c: 'retry', d: 'help' },
            gainByDate: {},
            last: null,
          },
        }),
    })

    expect(await screen.findByTestId('progress-rating')).toHaveTextContent(/^640$/)
  })

  it('PRG-04 o rating na tela muda junto com a regra de rating quando a pessoa resolve um quebra-cabeça', async () => {
    await renderApp('/app/progresso', {
      seed: async (seedStore) => {
        await seedStore.appendEvent('lesson.completed', { lessonId: 'o-peao' })
      },
    })
    expect(await screen.findByTestId('progress-rating')).toHaveTextContent(/^600$/)

    await act(async () => {
      await store.appendEvent('puzzle.solved', { puzzleId: 'p1', puzzleRating: 600, misses: 0, hintUsed: false })
    })
    // quanto vale o acerto limpo é regra do core (PUZ-06); a tela mostra o rating que sai dela
    const gain = ratingDelta(600, 600, 'clean')
    expect(screen.getByTestId('progress-rating')).toHaveTextContent(new RegExp(`^${600 + gain}$`))
    expect(within(card('Quebra-cabeças')).getByText(`+${gain} na semana`)).toBeInTheDocument()
  })

  it('PRG-04 o número dos quebra-cabeças é chamado de rating e vem com o nível da pessoa', async () => {
    await renderApp('/app/progresso', {
      seed: (seedStore) =>
        withServerState(seedStore, {
          events: 1,
          activeDates: ['2026-12-16'],
          // 840 de rating é o nível 2 (um nível a cada 200 pontos a partir de 600)
          puzzles: { rating: 840, solved: { a: 'clean' }, gainByDate: {}, last: null },
        }),
    })

    expect(await screen.findByTestId('progress-rating')).toHaveTextContent(/^840$/)
    expect(within(card('Quebra-cabeças')).getByText('rating · nível 2, Curioso')).toBeInTheDocument()
  })

  it('PRG-04 mostra as aberturas vistas: variações vistas do total de variações', async () => {
    await renderApp('/app/progresso', {
      content: withOpenings(),
      seed: async (seedStore) => {
        await seedStore.appendEvent('opening.line_completed', { openingId: 'italiana', variationId: 'giuoco-piano' })
      },
    })

    await waitFor(() => expect(screen.getByTestId('progress-openings')).toHaveTextContent(/^1 \/ 3$/))
    expect(within(card('Aberturas')).getByText('variações vistas')).toBeInTheDocument()
  })

  it('PRG-04 treinar de novo a mesma variação não soma nas aberturas vistas', async () => {
    await renderApp('/app/progresso', {
      content: withOpenings(),
      seed: async (seedStore) => {
        await seedStore.appendEvent('opening.line_completed', { openingId: 'italiana', variationId: 'giuoco-piano' })
        await seedStore.appendEvent('opening.line_completed', { openingId: 'italiana', variationId: 'giuoco-piano' })
        await seedStore.appendEvent('opening.line_completed', { openingId: 'siciliana', variationId: 'najdorf' })
      },
    })

    await waitFor(() => expect(screen.getByTestId('progress-openings')).toHaveTextContent(/^2 \/ 3$/))
  })

  it('PRG-04 no computador, as lições aparecem por nível da trilha e as aberturas por abertura', async () => {
    mockMatchMedia(WIDE_QUERY, true)
    await renderApp('/app/progresso', {
      content: withOpenings(),
      seed: async (seedStore) => {
        await seedStore.appendEvent('lesson.completed', { lessonId: 'o-peao' })
        await seedStore.appendEvent('opening.line_completed', { openingId: 'italiana', variationId: 'giuoco-piano' })
      },
    })

    await waitFor(() => expect(screen.getByTestId('progress-lessons')).toHaveTextContent(/^1 de 3$/))
    const lessons = card('Lições')
    expect(within(lessons).getByText('Iniciante').parentElement).toHaveTextContent(/^Iniciante1 de 2$/)
    expect(within(lessons).getByText('Intermediário').parentElement).toHaveTextContent(/^Intermediário0 de 1$/)
    expect(within(lessons).getByRole('progressbar', { name: 'Lições concluídas no nível Iniciante' })).toHaveAttribute(
      'aria-valuenow',
      '50',
    )

    await waitFor(() => expect(screen.getByTestId('progress-openings')).toHaveTextContent(/^1 de 3 variações$/))
    const openings = card('Aberturas')
    expect(within(openings).getByText('Abertura Italiana').parentElement).toHaveTextContent(/^Abertura Italiana1 de 2$/)
    expect(within(openings).getByText('Defesa Siciliana').parentElement).toHaveTextContent(/^Defesa Siciliana0 de 1$/)
  })
})

describe('tela de progresso: o conteúdo de verdade', () => {
  it('AB-24 o total de variações do progresso conta as doze aberturas', async () => {
    const { openings } = realContent()
    expect(openings).toHaveLength(12)
    await renderApp('/app/progresso', { content: realContent() })
    await waitFor(() => expect(screen.getByTestId('progress-openings')).toHaveTextContent(/^0 \/ 38$/))
  })
})

describe('tela de progresso: os extras de DA-11', () => {
  it('PRG-04 mostra o recorde de sequência ao lado da sequência atual', async () => {
    today('2026-12-10')
    await renderApp('/app/progresso', {
      seed: async (seedStore) => {
        // três dias seguidos, três dias parados e uma atividade hoje
        await activeOn(seedStore, ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-16'])
        seedStore.refresh()
      },
    })

    expect(await screen.findByTestId('progress-streak')).toHaveTextContent(/^1$/)
    expect(screen.getByTestId('progress-streak-label')).toHaveTextContent(/^dia seguido · recorde 3$/)
  })

  it('PRG-04 mostra o calendário dos últimos 35 dias com os dias de atividade marcados', async () => {
    today('2026-12-10')
    await renderApp('/app/progresso', {
      seed: async (seedStore) => {
        await activeOn(seedStore, ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-16'])
        seedStore.refresh()
      },
    })

    const calendar = await screen.findByRole('img', {
      name: 'Calendário de atividade: 4 dos últimos 35 dias com atividade',
    })
    const cells = [...calendar.querySelectorAll('i')]
    expect(cells).toHaveLength(35)
    expect(cells[0]).toHaveAttribute('data-date', '2026-11-12')
    expect(cells[34]).toHaveAttribute('data-date', '2026-12-16')
    expect(cells.filter((cell) => cell.classList.contains('on')).map((cell) => cell.getAttribute('data-date'))).toEqual(
      ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-16'],
    )
    expect(within(card('Últimos 35 dias')).getByText('4 dias')).toBeInTheDocument()
  })

  it('PRG-04 mostra o ganho de rating da semana, sem somar o das semanas anteriores', async () => {
    // 16 de dezembro de 2026 é quarta: a semana vai de 14 a 20
    today('2026-12-16')
    await renderApp('/app/progresso', {
      seed: (seedStore) =>
        withServerState(seedStore, {
          events: 3,
          activeDates: ['2026-12-11', '2026-12-14', '2026-12-16'],
          puzzles: {
            rating: 640,
            solved: { a: 'clean', b: 'clean', c: 'clean' },
            gainByDate: { '2026-12-11': 19, '2026-12-14': 12, '2026-12-16': 9 },
            last: { puzzleId: 'c', delta: 9 },
          },
        }),
    })

    expect(await screen.findByTestId('progress-rating')).toHaveTextContent(/^640$/)
    expect(within(card('Quebra-cabeças')).getByText('+21 na semana')).toBeInTheDocument()
  })

  it('PRG-04 mostra as partidas: jogadas, vitórias, empates e derrotas', async () => {
    const game = (id: number, result: 'win' | 'loss' | 'draw') => ({
      gameId: `1111111${id}-1111-4111-8111-111111111111`,
      level: 1,
      color: 'white' as const,
      result,
      reason: result === 'draw' ? ('stalemate' as const) : ('checkmate' as const),
      plies: 30,
    })
    await renderApp('/app/progresso', {
      seed: async (seedStore) => {
        await seedStore.appendEvent('game.finished', game(1, 'win'))
        await seedStore.appendEvent('game.finished', game(2, 'win'))
        await seedStore.appendEvent('game.finished', game(3, 'loss'))
      },
    })

    const games = within(await waitFor(() => card('Partidas')))
    expect(games.getByText('3 jogadas')).toBeInTheDocument()
    expect(games.getByTestId('progress-games-wins')).toHaveTextContent(/^2 vitórias$/)
    expect(games.getByTestId('progress-games-draws')).toHaveTextContent(/^0 empates$/)
    expect(games.getByTestId('progress-games-losses')).toHaveTextContent(/^1 derrota$/)
  })
})

describe('tela de progresso: o Pip', () => {
  async function openTheDayAfter() {
    today('2026-12-16')
    return renderApp('/app/progresso', {
      seed: async (seedStore) => {
        await activeOn(seedStore, ['2026-12-16'])
        vi.setSystemTime(at('2026-12-17'))
        seedStore.refresh()
      },
    })
  }

  it('MAS-07 com sequência acima de 0 e sem atividade hoje, o Pip sono convida para uma atividade', async () => {
    await openTheDayAfter()

    expect(await screen.findByTestId('progress-streak')).toHaveTextContent(/^1$/)
    const invitation = screen.getByText(SLEEPY)
    expect(invitation.closest('.pipb')?.querySelector('[data-pip="sono"]')).not.toBeNull()
    expect(document.querySelectorAll('[data-pip="sono"]')).toHaveLength(1)
  })

  it('MAS-07 o convite do Pip sono não usa culpa, ameaça nem urgência', async () => {
    await openTheDayAfter()

    const balloon = (await screen.findByText(SLEEPY)).closest('.pipb')
    const sentence = balloon?.textContent ?? ''
    expect(sentence.length).toBeGreaterThan(0)
    expect(sentence.length).toBeLessThanOrEqual(100)
    expect(toneProblem(sentence)).toBeNull()
    expect(sentence).not.toMatch(/perder|perca|última|corra|depressa/i)
  })

  it('MAS-07 depois da atividade de hoje o Pip sono dá lugar ao Pip feliz', async () => {
    await openTheDayAfter()
    await screen.findByText(SLEEPY)

    await act(async () => {
      await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    })

    expect(screen.queryByText(SLEEPY)).not.toBeInTheDocument()
    expect(document.querySelector('[data-pip="sono"]')).toBeNull()
    expect(screen.getByText(ACTIVE).closest('.pipb')?.querySelector('[data-pip="feliz"]')).not.toBeNull()
    expect(screen.getByTestId('progress-streak')).toHaveTextContent(/^2$/)
  })

  it('MAS-07 com a sequência em 0 o Pip sono não aparece', async () => {
    today('2026-12-14')
    await renderApp('/app/progresso', {
      seed: async (seedStore) => {
        await activeOn(seedStore, ['2026-12-14'])
        // dois dias depois a sequência já zerou
        vi.setSystemTime(at('2026-12-16'))
        seedStore.refresh()
      },
    })

    expect(await screen.findByTestId('progress-streak')).toHaveTextContent(/^0$/)
    expect(document.querySelector('[data-pip="sono"]')).toBeNull()
    expect(screen.queryByText(SLEEPY)).not.toBeInTheDocument()
  })

  it('MAS-07 no computador o convite do Pip sono aparece uma vez só, dentro do cartão da sequência', async () => {
    mockMatchMedia(WIDE_QUERY, true)
    await openTheDayAfter()

    await screen.findByTestId('progress-streak')
    expect(screen.getAllByText(SLEEPY)).toHaveLength(1)
    const streakCard = screen.getByTestId('progress-streak').closest('.card')
    expect(streakCard?.querySelector('[data-pip="sono"]')).not.toBeNull()
    expect(streakCard).toContainElement(screen.getByText(SLEEPY))
  })

  it('MAS-08 a pessoa nova vê o Pip, uma frase que diz o porquê e um único botão de ação', async () => {
    await renderApp('/app/progresso')

    const sentence = await screen.findByText(EMPTY)
    const empty = sentence.closest('.empty')
    expect(empty?.querySelector('svg.pip')).not.toBeNull()
    // a tela inteira tem uma ação só: nenhum outro botão ou link fora da navegação
    expect(within(main()).queryAllByRole('button')).toHaveLength(0)
    const actions = within(main()).getAllByRole('link')
    expect(actions).toHaveLength(1)
    expect(actions[0]).toHaveTextContent('Fazer a primeira lição')
    expect(empty).toContainElement(actions[0] as HTMLElement)
  })

  it('MAS-08 o botão do estado vazio leva à primeira lição da trilha', async () => {
    const app = await renderApp('/app/progresso')

    const action = await screen.findByRole('link', { name: 'Fazer a primeira lição' })
    await waitFor(() => expect(action).toHaveAttribute('href', '/app/licao/o-peao'))
    await app.user.click(action)

    expect(app.path()).toBe('/app/licao/o-peao')
    expect(await screen.findByRole('grid')).toBeInTheDocument()
  })

  it('MAS-08 a pessoa nova vê a sequência em 0 e o rating inicial de 600', async () => {
    await renderApp('/app/progresso')

    expect(await screen.findByTestId('progress-streak')).toHaveTextContent(/^0$/)
    expect(screen.getByTestId('progress-streak-label')).toHaveTextContent(/^dias seguidos$/)
    expect(screen.getByTestId('progress-rating')).toHaveTextContent(/^600$/)
    expect(within(card('Quebra-cabeças')).getByText('rating inicial')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('progress-lessons')).toHaveTextContent(/^0 de 3$/))
  })

  it('MAS-08 depois da primeira atividade o estado vazio dá lugar ao progresso', async () => {
    await renderApp('/app/progresso')
    await screen.findByText(EMPTY)

    await act(async () => {
      await store.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    })

    expect(screen.queryByText(EMPTY)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Fazer a primeira lição' })).not.toBeInTheDocument()
    expect(screen.getByTestId('progress-streak')).toHaveTextContent(/^1$/)
    expect(screen.getByRole('heading', { name: 'Últimos 35 dias' })).toBeInTheDocument()
  })

  it('MAS-10 o desenho do Pip sono é decorativo e o convite dele é texto anunciado como status', async () => {
    await openTheDayAfter()

    const invitation = await screen.findByText(SLEEPY)
    expect(invitation.closest('[role="status"]')).not.toBeNull()
    const drawings = document.querySelectorAll('svg.pip')
    expect(drawings.length).toBeGreaterThan(0)
    for (const drawing of drawings) expect(drawing).toHaveAttribute('aria-hidden', 'true')
  })

  it('MAS-10 no estado vazio o desenho do Pip é decorativo e a frase é texto anunciado como status', async () => {
    await renderApp('/app/progresso')

    const sentence = await screen.findByText(EMPTY)
    expect(sentence.closest('[role="status"]')).not.toBeNull()
    const drawings = document.querySelectorAll('svg.pip')
    expect(drawings.length).toBeGreaterThan(0)
    for (const drawing of drawings) expect(drawing).toHaveAttribute('aria-hidden', 'true')
  })

  it('MAS-13 com "Mostrar o Pip" desligado o desenho some e o convite continua em texto', async () => {
    localStorage.setItem('pawnly-pip', '0')
    await openTheDayAfter()

    expect(await screen.findByText(SLEEPY)).toBeInTheDocument()
    expect(document.querySelectorAll('svg.pip')).toHaveLength(0)
  })
})

describe('tela de progresso: o convidado', () => {
  it('AUTH-04 o convidado vê que o progresso está guardado no aparelho e o caminho para criar a conta', async () => {
    const app = await renderApp('/app/progresso', {
      seed: async (seedStore) => {
        await seedStore.appendEvent('lesson.completed', { lessonId: 'o-peao' })
      },
    })

    expect(await screen.findByRole('heading', { level: 1, name: 'Seu progresso' })).toBeInTheDocument()
    expect(screen.getByText('Guardado neste aparelho')).toBeInTheDocument()
    expect(screen.getByText('Convidado')).toBeInTheDocument()
    expect(screen.getByText('Crie uma conta para levar o seu progresso a outro aparelho.')).toBeInTheDocument()

    await app.user.click(screen.getByRole('link', { name: 'Criar conta' }))
    expect(app.path()).toBe('/app/criar-conta')
  })

  it('AUTH-04 o convidado sem atividade vê "Conta nova" e nenhum convite para criar conta', async () => {
    await renderApp('/app/progresso')

    expect(await screen.findByText('Conta nova')).toBeInTheDocument()
    expect(screen.getByText('Convidado')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Criar conta' })).not.toBeInTheDocument()
  })
})

describe('lista de aberturas do desktop', () => {
  it('UI-08 se as aberturas não carregam, o painel mostra o erro com "Tentar de novo" e carrega ao tentar', async () => {
    mockMatchMedia(WIDE_QUERY, true)
    const api = installFakeApi()
    api.fail('/v1/content/openings', 503)
    const app = await renderApp('/app/progresso', { api })
    const retry = await screen.findByRole('button', { name: 'Tentar de novo' })

    api.fail('/v1/content/openings', null)
    await app.user.click(retry)
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Tentar de novo' })).not.toBeInTheDocument())
  })
})
