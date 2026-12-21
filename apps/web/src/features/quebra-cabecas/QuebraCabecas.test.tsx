import type { Puzzle } from '@pawnly/core'
import { act, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { store } from '../../lib/store'
import { type FakeApi, freezeTimers, installFakeApi, pieceOn, playMove, renderApp } from '../../test/harness'
import { mockMatchMedia } from '../../test/setup'
import { WIDE_QUERY } from '../../ui'

const NEXT = '/v1/puzzles/next'

function puzzle(id: string, rating: number, extra: Partial<Puzzle> = {}): Puzzle {
  return {
    id,
    // Mate em 1 de corredor: a torre vai de a1 a a8.
    fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
    lastMove: 'h8g8',
    solution: ['a1a8'],
    rating,
    goal: { type: 'mate', moves: 1 },
    themes: ['mate', 'mateIn1', 'backRankMate'],
    source: 'lichess',
    sourceUrl: `https://lichess.org/training/${id}`,
    license: 'CC0-1.0',
    ...extra,
  }
}

/** Mate em 2: a dama entrega em e8, a torre preta captura, a torre branca dá mate. */
function mateInTwo(id = 'mate2', rating = 640): Puzzle {
  return puzzle(id, rating, {
    fen: '3r2k1/5ppp/8/8/8/8/4Q1PP/4R1K1 w - - 0 1',
    lastMove: 'd7d8',
    solution: ['e2e8', 'd8e8', 'e1e8'],
    goal: { type: 'mate', moves: 2 },
    themes: ['mate', 'mateIn2', 'backRankMate'],
  })
}

/** Das Pretas e sem objetivo declarado: o cavalo dá xeque em c2 e ganha a torre. */
function knightFork(id = 'garfo', rating = 620): Puzzle {
  return puzzle(id, rating, {
    fen: '4k3/8/8/8/3n4/8/8/R3K3 b - - 0 1',
    lastMove: 'd1e1',
    solution: ['d4c2', 'e1d2', 'c2a1'],
    goal: null,
    themes: ['fork', 'endgame', 'short'],
  })
}

function batchOf(count: number, rating = 600): Puzzle[] {
  return Array.from({ length: count }, (_, index) => puzzle(`lote${index}`, rating))
}

function apiWith(puzzles: Puzzle[]): FakeApi {
  const api = installFakeApi()
  api.respond(`GET ${NEXT}`, 200, { puzzles })
  return api
}

async function openPuzzles(puzzles: Puzzle[], options: Parameters<typeof renderApp>[1] = {}) {
  const app = await renderApp('/app/quebra-cabecas', { api: apiWith(puzzles), ...options })
  await screen.findByRole('grid')
  return app
}

function shownId(): string | null {
  return screen.getByTestId('puzzle').getAttribute('data-puzzle-id')
}

/** Os pedidos de lote que a tela fez, com a query já lida. */
function batchRequests(api: FakeApi): URLSearchParams[] {
  return api.calls
    .filter((call) => call.url.startsWith(NEXT))
    .map((call) => new URLSearchParams(call.url.split('?')[1]))
}

/** Sobe o rating da pessoa para 792, a 8 pontos do nível 2, com 8 quebra-cabeças muito difíceis (+24 cada). */
async function seedRating792(seedStore: typeof store) {
  for (let index = 0; index < 8; index++) {
    await seedStore.appendEvent('puzzle.solved', {
      puzzleId: `antigo${index}`,
      puzzleRating: 4000,
      misses: 0,
      hintUsed: false,
    })
  }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('tela do quebra-cabeça', () => {
  it('PUZ-01 ao abrir mostra a posição, de quem é a vez ("Brancas jogam") e o objetivo ("Mate em 2")', async () => {
    await openPuzzles([mateInTwo()])
    expect(screen.getByRole('heading', { name: 'Quebra-cabeça' })).toBeInTheDocument()
    expect(screen.getByTestId('puzzle-task')).toHaveTextContent('Brancas jogam · Mate em 2')
    expect(screen.getByText('Encontre o melhor lance para as Brancas.')).toBeInTheDocument()
    expect(screen.getByRole('grid', { name: 'Quebra-cabeça, Brancas jogam' })).toBeInTheDocument()
    // a posição do quebra-cabeça está no tabuleiro
    expect(pieceOn('e2')).toBe('wq')
    expect(pieceOn('e1')).toBe('wr')
    expect(pieceOn('g1')).toBe('wk')
    expect(pieceOn('d8')).toBe('br')
    expect(pieceOn('g8')).toBe('bk')
    expect(document.querySelector('.bwrap')).toHaveAttribute('data-orientation', 'white')
  })

  it('PUZ-01 quebra-cabeça das Pretas sem objetivo declarado diz só "Pretas jogam", com as Pretas embaixo', async () => {
    await openPuzzles([knightFork()])
    expect(screen.getByTestId('puzzle-task')).toHaveTextContent(/^Pretas jogam$/)
    expect(screen.getByText('Encontre o melhor lance para as Pretas.')).toBeInTheDocument()
    expect(document.querySelector('.bwrap')).toHaveAttribute('data-orientation', 'black')
    expect(screen.queryByText(/Mate em/)).not.toBeInTheDocument()
  })

  it('PUZ-02 depois do lance certo, a resposta do adversário sai em até 700 ms e a tela espera o próximo lance', async () => {
    await openPuzzles([mateInTwo()])
    const user = freezeTimers()

    await playMove(user, 'e2', 'e8')
    // na hora do lance: a dama está em e8 e a torre preta ainda não respondeu
    expect(pieceOn('e8')).toBe('wq')
    expect(pieceOn('d8')).toBe('br')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(700)
    })
    // a torre preta capturou a dama
    expect(pieceOn('e8')).toBe('br')
    expect(pieceOn('d8')).toBeNull()
    // a tela espera o lance seguinte: nada resolvido ainda, e o tabuleiro aceita o lance
    expect(screen.getByTestId('puzzle')).toHaveAttribute('data-phase', 'your_turn')
    expect(screen.queryByTestId('puzzle-delta')).not.toBeInTheDocument()

    await playMove(user, 'e1', 'e8')
    expect(pieceOn('e8')).toBe('wr')
    vi.useRealTimers()
    expect(await screen.findByTestId('puzzle-delta')).toBeInTheDocument()
  })

  it('PUZ-02 a resposta do adversário é anunciada em texto para o leitor de tela', async () => {
    await openPuzzles([mateInTwo()])
    const user = freezeTimers()
    await playMove(user, 'e2', 'e8')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(700)
    })
    const live = document.querySelector('.bwrap [aria-live]')
    expect(live).toHaveTextContent('Torre de d8 captura dama em e8')
  })

  it('PUZ-02 no mate, outro lance que também dá xeque-mate resolve o quebra-cabeça', async () => {
    // Três mates em 1: a solução guardada é Dg7, e a pessoa joga Dh7.
    const app = await openPuzzles([
      puzzle('varios', 600, { fen: '7k/Q7/6K1/8/8/8/8/8 w - - 0 1', lastMove: 'g8h8', solution: ['a7g7'] }),
    ])
    await playMove(app.user, 'a7', 'h7')
    expect(await screen.findByText('Xeque-mate, resolvido sem ajuda!')).toBeInTheDocument()
    expect(screen.getByTestId('puzzle-misses')).toHaveTextContent('Erros: 0')
  })

  it('PUZ-03 o lance errado mostra "Não foi dessa vez, tente de novo", devolve a peça e conta um erro', async () => {
    const app = await openPuzzles([mateInTwo()])
    expect(screen.getByTestId('puzzle-misses')).toHaveTextContent('Erros: 0')

    await playMove(app.user, 'e2', 'e7')
    expect(await screen.findByText('Não foi dessa vez, tente de novo.')).toBeInTheDocument()
    expect(pieceOn('e2')).toBe('wq')
    expect(pieceOn('e7')).toBeNull()
    expect(screen.getByTestId('puzzle-misses')).toHaveTextContent('Erros: 1')

    await playMove(app.user, 'e1', 'f1')
    expect(pieceOn('e1')).toBe('wr')
    expect(screen.getByTestId('puzzle-misses')).toHaveTextContent('Erros: 2')
    // a pessoa continua no mesmo quebra-cabeça, e o lance certo segue valendo
    expect(shownId()).toBe('mate2')
    await playMove(app.user, 'e2', 'e8')
    expect(pieceOn('e8')).toBe('wq')
    expect(screen.queryByText('Não foi dessa vez, tente de novo.')).not.toBeInTheDocument()
  })

  it('MAS-04 no lance errado aparece o Pip errou com a frase, como status e sem tirar pontos', async () => {
    const app = await openPuzzles([puzzle('mate1', 600)])
    await playMove(app.user, 'a1', 'a7')
    const sentence = await screen.findByText('Não foi dessa vez, tente de novo.')
    const balloon = sentence.closest('[role="status"]') as HTMLElement
    expect(balloon.querySelector('[data-pip="errou"] svg')).toHaveAttribute('aria-hidden', 'true')
    expect(document.querySelector('[data-pip="feliz"]')).toBeNull()
    // sem penalidade: o rating continua o mesmo, antes e depois de resolver
    expect(screen.getByTestId('puzzle-rating')).toHaveTextContent('600')
    await playMove(app.user, 'a1', 'a8')
    expect(await screen.findByTestId('puzzle-delta')).toHaveTextContent('+0')
    expect(screen.getByTestId('puzzle-rating')).toHaveTextContent('600')
  })

  it('PUZ-04 a dica destaca a peça a mover', async () => {
    const app = await openPuzzles([mateInTwo()])
    expect(document.querySelector('[data-hl="e2"]')).toBeNull()

    await app.user.click(screen.getByRole('button', { name: 'Dica' }))
    expect(document.querySelector('[data-hl="e2"]')).not.toBeNull()
    // só a casa da peça fica destacada
    expect([...document.querySelectorAll('[data-hl]')].map((node) => node.getAttribute('data-hl'))).toEqual(['e2'])
    const sentence = screen.getByText('Dica: mova a peça de e2 (dama).')
    expect(sentence.closest('[role="status"]')?.querySelector('[data-pip="pensando"]')).not.toBeNull()
    // a dica não joga pela pessoa
    expect(pieceOn('e2')).toBe('wq')
    expect(screen.getByTestId('puzzle')).toHaveAttribute('data-phase', 'your_turn')
  })

  it('PUZ-04 quebra-cabeça resolvido depois da dica fica marcado como resolvido com ajuda e não soma rating', async () => {
    const app = await openPuzzles([puzzle('mate1', 600)])
    await app.user.click(screen.getByRole('button', { name: 'Dica' }))
    await playMove(app.user, 'a1', 'a8')

    expect(await screen.findByText('Resolvido com ajuda. A dica também ensina.')).toBeInTheDocument()
    expect(screen.getByTestId('puzzle-delta')).toHaveTextContent('+0')
    expect(screen.getByTestId('puzzle-rating')).toHaveTextContent('600')
    const recents = screen.getByTestId('puzzle-recents')
    expect(within(recents).getByText('+0 · resolvido com ajuda · hoje')).toBeInTheDocument()
    expect(store.getSnapshot().puzzles.solvedIds).toEqual(['mate1'])
  })

  it('PUZ-03 os erros do quebra-cabeça não zeram ao reabrir: resolvido depois, não soma rating', async () => {
    const app = await openPuzzles([puzzle('mate1', 600)])
    await playMove(app.user, 'a1', 'a7')
    await screen.findByText('Não foi dessa vez, tente de novo.')

    app.unmount()
    const again = await renderApp('/app/quebra-cabecas', { api: app.api })
    await screen.findByRole('grid')
    expect(screen.getByTestId('puzzle-misses')).toHaveTextContent('1')
    await playMove(again.user, 'a1', 'a8')

    expect(await screen.findByTestId('puzzle-delta')).toHaveTextContent('+0')
    expect(screen.getByTestId('puzzle-rating')).toHaveTextContent('600')
  })

  it('PUZ-04 a dica não é esquecida ao reabrir: o quebra-cabeça continua resolvido com ajuda', async () => {
    const app = await openPuzzles([puzzle('mate1', 600)])
    await app.user.click(screen.getByRole('button', { name: 'Dica' }))

    app.unmount()
    const again = await renderApp('/app/quebra-cabecas', { api: app.api })
    await screen.findByRole('grid')
    await playMove(again.user, 'a1', 'a8')

    expect(await screen.findByText('Resolvido com ajuda. A dica também ensina.')).toBeInTheDocument()
    expect(screen.getByTestId('puzzle-delta')).toHaveTextContent('+0')
    expect(screen.getByTestId('puzzle-rating')).toHaveTextContent('600')
  })

  it('PUZ-05 a pessoa nova começa em 600: a tela pede um lote de 20 para o rating 600', async () => {
    const app = await openPuzzles(batchOf(20))
    expect(screen.getByTestId('puzzle-rating')).toHaveTextContent('600')
    const requests = batchRequests(app.api)
    expect(requests).toHaveLength(1)
    expect(requests[0]?.get('rating')).toBe('600')
    expect(requests[0]?.get('count')).toBe('20')
    expect(requests[0]?.has('exclude')).toBe(false)
  })

  it('PUZ-05 o quebra-cabeça mostrado fica a até 100 pontos do rating: o que está fora da janela é pulado', async () => {
    const app = await openPuzzles([puzzle('dificil', 900), puzzle('facil', 499), puzzle('perto', 700)])
    expect(shownId()).toBe('perto')
    // pulando, a tela busca outro lote e não cai para os que estão fora da janela
    await app.user.click(screen.getByRole('button', { name: 'Próximo' }))
    await waitFor(() => expect(batchRequests(app.api)).toHaveLength(2))
    await waitFor(() => expect(shownId()).toBe('perto'))
  })

  it('PUZ-05 o lote seguinte é pedido para o rating atual da pessoa, com os já resolvidos em exclude', async () => {
    const app = await openPuzzles([puzzle('novo', 800)], { seed: seedRating792 })
    expect(screen.getByTestId('puzzle-rating')).toHaveTextContent('792')
    const [request] = batchRequests(app.api)
    expect(request?.get('rating')).toBe('792')
    // a ordem dos ids não importa: o que conta é a api saber tudo o que já foi resolvido
    expect(request?.get('exclude')?.split(',').sort()).toEqual(
      Array.from({ length: 8 }, (_, index) => `antigo${index}`),
    )
    expect(shownId()).toBe('novo')
  })

  it('PUZ-05 "Próximo" depois de resolver traz outro quebra-cabeça, sem repetir o resolvido', async () => {
    const app = await openPuzzles(batchOf(20))
    expect(shownId()).toBe('lote0')
    await playMove(app.user, 'a1', 'a8')
    await screen.findByTestId('puzzle-delta')

    await app.user.click(screen.getByRole('button', { name: 'Próximo' }))
    await waitFor(() => expect(shownId()).toBe('lote1'))
    expect(screen.queryByTestId('puzzle-delta')).not.toBeInTheDocument()
    expect(screen.getByTestId('puzzle-misses')).toHaveTextContent('Erros: 0')
    // 19 ainda servem: a tela não pediu outro lote
    expect(batchRequests(app.api)).toHaveLength(1)
  })

  it('PUZ-05 com menos de 5 quebra-cabeças úteis no lote, a tela busca outro', async () => {
    const app = await openPuzzles(batchOf(5))
    await playMove(app.user, 'a1', 'a8')
    await screen.findByTestId('puzzle-delta')
    app.api.respond(`GET ${NEXT}`, 200, { puzzles: [puzzle('reposto', 610)] })

    await app.user.click(screen.getByRole('button', { name: 'Próximo' }))
    await waitFor(() => expect(shownId()).toBe('reposto'))
    const requests = batchRequests(app.api)
    expect(requests).toHaveLength(2)
    expect(requests[1]?.get('rating')).toBe('612')
    expect(requests[1]?.get('exclude')).toBe('lote0')
  })

  it('PUZ-05 quando só restam resolvidos na janela, a tela repete um deles e o rating não soma de novo', async () => {
    // a pessoa já resolveu "mate1"; a api, sem nada novo na janela, completa o lote com ele
    const app = await openPuzzles([puzzle('mate1', 600)], {
      seed: async (seedStore) => {
        await seedStore.appendEvent('puzzle.solved', {
          puzzleId: 'mate1',
          puzzleRating: 600,
          misses: 0,
          hintUsed: false,
        })
      },
    })
    expect(shownId()).toBe('mate1')
    expect(screen.getByTestId('puzzle-rating')).toHaveTextContent('612')

    await playMove(app.user, 'a1', 'a8')
    expect(await screen.findByTestId('puzzle-delta')).toHaveTextContent('+0')
    expect(screen.getByTestId('puzzle-rating')).toHaveTextContent('612')
    expect(within(screen.getByTestId('puzzle-recents')).getAllByText('Mate em 1')).toHaveLength(1)
  })

  it('PUZ-06 resolver sem erro nem dica atualiza o rating e mostra a variação "+12"', async () => {
    const app = await openPuzzles([puzzle('mate1', 600)])
    expect(screen.getByTestId('puzzle-rating')).toHaveTextContent('600')
    expect(screen.queryByTestId('puzzle-delta')).not.toBeInTheDocument()

    await playMove(app.user, 'a1', 'a8')
    expect(await screen.findByTestId('puzzle-delta')).toHaveTextContent('+12')
    expect(screen.getByTestId('puzzle-rating')).toHaveTextContent('612')
  })

  it('PUZ-06 resolver um quebra-cabeça conta a atividade do dia', async () => {
    const app = await openPuzzles([puzzle('mate1', 600)])
    expect(store.getSnapshot().streak).toMatchObject({ current: 0, activeToday: false })
    await playMove(app.user, 'a1', 'a8')
    await screen.findByTestId('puzzle-delta')

    await act(async () => {
      await app.router.navigate('/app')
    })
    expect(await screen.findByTestId('streak-count')).toHaveTextContent('1')
    expect(screen.getByText('Meta de hoje cumprida')).toBeInTheDocument()
  })

  it('PUZ-06 com erro no caminho o quebra-cabeça é resolvido, conta o dia e o rating não cai', async () => {
    const app = await openPuzzles([mateInTwo('mate2', 600)])
    await playMove(app.user, 'e2', 'e7')
    await playMove(app.user, 'e2', 'e8')
    await waitFor(() => expect(pieceOn('e8')).toBe('br'))
    await playMove(app.user, 'e1', 'e8')

    expect(await screen.findByText('Resolvido! Tentar de novo valeu a pena.')).toBeInTheDocument()
    expect(screen.getByTestId('puzzle-delta')).toHaveTextContent('+0')
    expect(screen.getByTestId('puzzle-rating')).toHaveTextContent('600')
    expect(store.getSnapshot().streak.activeToday).toBe(true)
  })

  it('PUZ-06 a lista Recentes guarda cada quebra-cabeça resolvido com a variação do rating, e continua lá ao reabrir', async () => {
    mockMatchMedia(WIDE_QUERY, true)
    const app = await openPuzzles([puzzle('mate1', 600), knightFork('garfo', 610)])
    expect(screen.queryByTestId('puzzle-recents')).not.toBeInTheDocument()
    await playMove(app.user, 'a1', 'a8')
    await screen.findByTestId('puzzle-delta')

    const recents = screen.getByTestId('puzzle-recents')
    expect(within(recents).getByText('Mate em 1')).toBeInTheDocument()
    expect(within(recents).getByText('+12 · hoje')).toBeInTheDocument()
    expect(screen.getByText('1 de 10')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Rating no último quebra-cabeça: de 600 para 612' })).toBeInTheDocument()

    app.unmount()
    await renderApp('/app/quebra-cabecas', { api: app.api })
    await screen.findByRole('grid')
    expect(within(screen.getByTestId('puzzle-recents')).getByText('+12 · hoje')).toBeInTheDocument()
  })

  it('MAS-03 ao resolver aparece o Pip feliz com uma frase de até 100 caracteres', async () => {
    const app = await openPuzzles([puzzle('mate1', 600)])
    expect(document.querySelector('[data-pip="feliz"]')).toBeNull()
    await playMove(app.user, 'a1', 'a8')

    const sentence = await screen.findByText('Xeque-mate, resolvido sem ajuda!')
    expect((sentence.textContent ?? '').length).toBeLessThanOrEqual(100)
    const balloon = sentence.closest('[role="status"]') as HTMLElement
    expect(balloon.querySelector('[data-pip="feliz"] svg')).toHaveAttribute('aria-hidden', 'true')
    expect(document.querySelector('[data-pip="errou"]')).toBeNull()
  })

  it('MAS-03 quebra-cabeça que não é de mate também termina com o Pip feliz', async () => {
    const app = await openPuzzles([knightFork()])
    await playMove(app.user, 'd4', 'c2')
    await waitFor(() => expect(pieceOn('d2')).toBe('wk'))
    await playMove(app.user, 'c2', 'a1')

    const sentence = await screen.findByText('Resolvido sem ajuda, muito bem!')
    expect(sentence.closest('[role="status"]')?.querySelector('[data-pip="feliz"]')).not.toBeNull()
  })

  it('MAS-06 o acerto que sobe a pessoa de nível mostra o Pip de coroa com a frase da conquista', async () => {
    const app = await openPuzzles([puzzle('subida', 800)], { seed: seedRating792 })
    expect(document.querySelector('[data-pip="vitoria"]')).toBeNull()

    await playMove(app.user, 'a1', 'a8')
    expect(await screen.findByTestId('puzzle-delta')).toHaveTextContent('+12')
    expect(screen.getByTestId('puzzle-rating')).toHaveTextContent('804')
    const sentence = await screen.findByText('Você subiu para o nível 2, Curioso. Que conquista!')
    expect(sentence).toHaveAttribute('role', 'status')
    expect(sentence.closest('.celeb')?.querySelector('[data-pip="vitoria"] svg')).toHaveAttribute('aria-hidden', 'true')
  })

  it('MAS-06 acerto que não muda o nível não mostra comemoração', async () => {
    const app = await openPuzzles([puzzle('mate1', 600)])
    await playMove(app.user, 'a1', 'a8')
    await screen.findByTestId('puzzle-delta')
    expect(document.querySelector('[data-pip="vitoria"]')).toBeNull()
  })

  it('PUZ-07 a tela mostra a fonte e a licença do quebra-cabeça', async () => {
    await openPuzzles([puzzle('mate1', 600)])
    expect(screen.getByTestId('puzzle-source')).toHaveTextContent('Fonte: Lichess · CC0')
  })
})

describe('quebra-cabeças sem rede', () => {
  it('MAS-08 sem quebra-cabeças baixados e sem rede, mostra o Pip, uma frase que diz o porquê e um botão', async () => {
    const api = installFakeApi()
    api.fail(NEXT, 'network')
    const app = await renderApp('/app/quebra-cabecas', { api })

    const sentence = await screen.findByText('Sem internet e sem quebra-cabeças baixados, conecte-se para baixar 20.')
    expect(sentence).toHaveAttribute('role', 'status')
    expect(document.querySelectorAll('svg.pip')).toHaveLength(1)
    expect(document.querySelector('[data-pip="pensando"] svg')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByText('Nenhum baixado')).toBeInTheDocument()
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
    expect(screen.getAllByRole('button')).toHaveLength(1)

    // a rede voltou: o botão baixa o lote e o quebra-cabeça aparece
    api.fail(NEXT, null)
    api.respond(`GET ${NEXT}`, 200, { puzzles: [puzzle('mate1', 600)] })
    await app.user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    await screen.findByRole('grid')
    expect(shownId()).toBe('mate1')
  })

  it('MAS-13 com "Mostrar o Pip" desligado, o vazio e o erro do quebra-cabeça ficam só com a frase em texto', async () => {
    localStorage.setItem('pawnly-pip', '0')
    const api = installFakeApi()
    api.fail(NEXT, 'network')
    const app = await renderApp('/app/quebra-cabecas', { api })
    const empty = await screen.findByText('Sem internet e sem quebra-cabeças baixados, conecte-se para baixar 20.')
    expect(empty).toHaveAttribute('role', 'status')
    expect(document.querySelectorAll('svg.pip')).toHaveLength(0)

    api.fail(NEXT, null)
    api.respond(`GET ${NEXT}`, 200, { puzzles: [puzzle('mate1', 600)] })
    await app.user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    await screen.findByRole('grid')
    await playMove(app.user, 'a1', 'a7')
    expect(await screen.findByText('Não foi dessa vez, tente de novo.')).toBeInTheDocument()
    expect(document.querySelectorAll('svg.pip')).toHaveLength(0)
  })

  it('PUZ-05 o lote de 20 fica guardado no aparelho: sem rede, a pessoa segue resolvendo os baixados', async () => {
    const app = await openPuzzles(batchOf(20))
    await playMove(app.user, 'a1', 'a8')
    await screen.findByTestId('puzzle-delta')

    // a rede caiu e o app foi reaberto
    app.api.fail(NEXT, 'network')
    app.unmount()
    const again = await renderApp('/app/quebra-cabecas', { api: app.api })
    await screen.findByRole('grid')
    expect(shownId()).toBe('lote1')
    await playMove(again.user, 'a1', 'a8')
    expect(await screen.findByTestId('puzzle-delta')).toHaveTextContent('+12')
    await again.user.click(screen.getByRole('button', { name: 'Próximo' }))
    await waitFor(() => expect(shownId()).toBe('lote2'))
    expect(batchRequests(app.api)).toHaveLength(1)
  })

  it('MAS-08 sem rede, quando os baixados acabam, a tela diz o porquê em vez de repetir', async () => {
    const app = await openPuzzles([puzzle('unico', 600)])
    await playMove(app.user, 'a1', 'a8')
    await screen.findByTestId('puzzle-delta')

    app.api.fail(NEXT, 'network')
    await app.user.click(screen.getByRole('button', { name: 'Próximo' }))
    expect(
      await screen.findByText('Sem internet e sem quebra-cabeças baixados, conecte-se para baixar 20.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
  })

  it('UI-08 quando a busca do lote falha no servidor, a tela mostra o erro com "Tentar de novo"', async () => {
    const api = installFakeApi()
    api.fail(NEXT, 503)
    const app = await renderApp('/app/quebra-cabecas', { api })
    expect(await screen.findByText('Não deu para carregar agora.')).toBeInTheDocument()

    api.fail(NEXT, null)
    api.respond(`GET ${NEXT}`, 200, { puzzles: [puzzle('mate1', 600)] })
    await app.user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    await screen.findByRole('grid')
    expect(shownId()).toBe('mate1')
  })

  it('MAS-08 quando o servidor não tem quebra-cabeça para o rating, a tela diz isso e oferece tentar de novo', async () => {
    await renderApp('/app/quebra-cabecas', { api: apiWith([]) })
    const sentence = await screen.findByText(
      'Não achei quebra-cabeças para o seu rating agora. Tente de novo daqui a pouco.',
    )
    expect(sentence).toHaveAttribute('role', 'status')
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
  })
})

describe('quebra-cabeças no resto do app', () => {
  it('PUZ-05 o cartão "Quebra-cabeça do dia" da tela inicial mostra o rating e abre o próximo da fila', async () => {
    const app = await renderApp('/app', { api: apiWith([puzzle('da-fila', 630), puzzle('depois', 600)]) })
    const card = await screen.findByRole('link', { name: /Quebra-cabeça do dia/ })
    expect(card).toHaveTextContent('Seu rating: 600')

    await app.user.click(card)
    expect(app.path()).toBe('/app/quebra-cabecas')
    await screen.findByRole('grid')
    expect(shownId()).toBe('da-fila')
  })

  it('PUZ-01 a tela entra sozinha no hub Treinar e fica debaixo da aba Treinar', async () => {
    const app = await renderApp('/app/treinar', { api: apiWith([puzzle('mate1', 600)]) })
    await app.user.click(await screen.findByRole('link', { name: 'Quebra-cabeças' }))
    expect(app.path()).toBe('/app/quebra-cabecas')
    await screen.findByRole('grid')
    const tabs = screen.getByRole('navigation', { name: 'Navegação do app' })
    expect(within(tabs).getByRole('link', { name: 'Treinar' })).toHaveAttribute('aria-current', 'page')
  })

  it('PUZ-01 no desktop a barra lateral tem o item Quebra-cabeças, marcado na tela', async () => {
    mockMatchMedia(WIDE_QUERY, true)
    await openPuzzles([puzzle('mate1', 600)])
    const side = screen.getByRole('complementary', { name: 'Barra lateral' })
    expect(within(side).getByRole('link', { name: 'Quebra-cabeças' })).toHaveAttribute('aria-current', 'page')
  })
})
