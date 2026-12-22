import {
  CPU_REPLY_MS,
  describeMove,
  type Opening,
  type OpeningVariation,
  PIP_SENTENCE_MAX,
  sanPtBr,
  startTraining,
  trainingSideAt,
} from '@pawnly/core'
import { act, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { t } from '../../lib/i18n'
import { store } from '../../lib/store'
import { freezeTimers, installFakeApi, pieceOn, playMove, realContent, renderApp, typeMove } from '../../test/harness'
import { mockMatchMedia } from '../../test/setup'
import { WIDE_QUERY } from '../../ui'
import { fixtureOpening, fixtureVariation, openingsContent, ucisOf } from './test-fixture'

type App = Awaited<ReturnType<typeof renderApp>>
type User = App['user']

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const ITALIANA = fixtureOpening('italiana')
const SICILIANA = fixtureOpening('siciliana')
const GIUOCO = fixtureVariation('italiana', 'giuoco-piano')
const HUNGARA = fixtureVariation('italiana', 'hungara')
const ALAPIN = fixtureVariation('siciliana', 'alapin')

async function openTraining(id: string, options: Parameters<typeof renderApp>[1] = {}): Promise<App> {
  const app = await renderApp(`/app/aberturas/${id}`, { content: openingsContent(), ...options })
  await skipLesson(app.user)
  return app
}

/** A aula vem antes do treino (AB-02): o teste do treino pula por ela. */
async function skipLesson(user: User): Promise<void> {
  await screen.findByTestId('aula-variacao')
  await user.click(screen.getByRole('button', { name: 'Pular para o treino' }))
  await screen.findByTestId('opening-variation')
}

/** A variação que a tela diz estar em treino. */
function shownVariation(opening: Opening): OpeningVariation {
  const text = screen.getByTestId('opening-variation').textContent ?? ''
  const found = opening.variations.find((item) => text === `Variação: ${item.name}`)
  if (!found) throw new Error(`a tela mostra "${text}", que não é variação de ${opening.id}`)
  return found
}

/** Troca para uma variação pelo "Escolher a variação", para o teste saber a linha que vai jogar. */
async function choose(user: User, line: OpeningVariation): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Escolher a variação' }))
  await user.click(screen.getByRole('button', { name: new RegExp(line.name) }))
  await skipLesson(user)
  await waitFor(() => expect(screen.getByTestId('opening-variation')).toHaveTextContent(`Variação: ${line.name}`))
}

async function play(user: User, uci: string): Promise<void> {
  await playMove(user, uci.slice(0, 2), uci.slice(2, 4))
}

/** Espera a CPU jogar o lance `index` da linha. */
async function cpuPlayed(line: OpeningVariation, index: number): Promise<void> {
  const san = sanPtBr(line.line[index]?.san ?? '')
  await screen.findByText(`CPU jogou ${san} (${line.name})`)
}

/** Joga a linha do começo até o fim (ou até `until` lances): a pessoa joga os lances dela e espera os da CPU. */
async function playLine(user: User, opening: Opening, line: OpeningVariation, until = line.line.length): Promise<void> {
  const ucis = ucisOf(opening, line)
  for (let index = 0; index < until; index++) {
    if (trainingSideAt(opening.color, index) === 'you') await play(user, ucis[index] as string)
    else await cpuPlayed(line, index)
  }
}

describe('treino de abertura: a variação', () => {
  it('OPN-02 ao começar o treino a CPU escolhe uma variação do repertório e o treino fica registrado com ela', async () => {
    await openTraining('italiana')
    const picked = shownVariation(ITALIANA)
    expect(ITALIANA.variations).toContain(picked)
    await waitFor(() => expect(store.getSnapshot().openings.items.italiana?.last).toBe(picked.id))
    // começar um treino não conta atividade nem marca variação
    expect(store.getSnapshot().openings.items.italiana?.seen).toEqual([])
    expect(store.getSnapshot().streak.activeToday).toBe(false)
  })

  it('OPN-02 a variação sorteada é diferente da do treino anterior', async () => {
    await openTraining('siciliana', {
      seed: async (seedStore) => {
        await seedStore.appendEvent('opening.training_started', {
          openingId: 'siciliana',
          variationId: 'aberta',
          chosen: false,
        })
      },
    })
    expect(shownVariation(SICILIANA).id).toBe('alapin')
  })

  it('OPN-02 e, se o treino anterior foi a outra, a sorteada também é a outra', async () => {
    await openTraining('siciliana', {
      seed: async (seedStore) => {
        await seedStore.appendEvent('opening.training_started', {
          openingId: 'siciliana',
          variationId: 'alapin',
          chosen: true,
        })
      },
    })
    expect(shownVariation(SICILIANA).id).toBe('aberta')
  })

  it('OPN-02 "Treinar outra variação" nunca repete a variação que estava em treino', async () => {
    const app = await openTraining('italiana')
    const seen = new Set<string>()
    let previous = shownVariation(ITALIANA)
    for (let round = 0; round < 8; round++) {
      await app.user.click(screen.getByRole('button', { name: 'Treinar outra variação' }))
      const current = shownVariation(ITALIANA)
      expect(current.id).not.toBe(previous.id)
      seen.add(current.id)
      previous = current
    }
    expect(seen.size).toBeGreaterThanOrEqual(2)
    await waitFor(() => expect(store.getSnapshot().openings.items.italiana?.last).toBe(previous.id))
  })

  it('OPN-02 abrir a mesma abertura várias vezes seguidas mostra, a cada vez, uma variação diferente da anterior', async () => {
    const ids: string[] = []
    for (let visit = 0; visit < 6; visit++) {
      // o progresso fica no aparelho entre uma visita e outra: é dele que vem o treino anterior
      const app = await renderApp('/app/aberturas/siciliana', { content: openingsContent() })
      await skipLesson(app.user)
      const shown = shownVariation(SICILIANA)
      await waitFor(() => expect(store.getSnapshot().openings.items.siciliana?.last).toBe(shown.id))
      ids.push(shown.id)
      app.unmount()
    }
    // com duas variações no repertório, não repetir a anterior é alternar
    for (let visit = 1; visit < ids.length; visit++) expect(ids[visit], `visita ${visit + 1}`).not.toBe(ids[visit - 1])
    expect(new Set(ids)).toEqual(new Set(['aberta', 'alapin']))
  })

  it('OPN-02 com uma variação só no repertório, o treino usa ela de novo', async () => {
    const app = await openTraining('londres')
    expect(screen.getByTestId('opening-variation')).toHaveTextContent('Variação: Linha principal')
    await app.user.click(screen.getByRole('button', { name: 'Treinar outra variação' }))
    expect(screen.getByTestId('opening-variation')).toHaveTextContent('Variação: Linha principal')
    expect(pieceOn('d2')).toBe('wp')
  })

  it('OPN-10 "Escolher a variação" deixa a pessoa escolher a variação em vez do sorteio', async () => {
    const app = await openTraining('italiana')
    await app.user.click(screen.getByRole('button', { name: 'Escolher a variação' }))
    const list = screen.getByRole('region', { name: 'Variações do repertório' })
    expect(
      within(list)
        .getAllByRole('button')
        .map((button) => button.querySelector('b')?.textContent),
    ).toEqual(['Giuoco Piano', 'Dois Cavalos', 'Húngara'])

    await app.user.click(within(list).getByRole('button', { name: /Húngara/ }))
    await skipLesson(app.user)
    expect(screen.getByTestId('opening-variation')).toHaveTextContent('Variação: Húngara')
    expect(screen.getByText('Variação escolhida: Húngara, uma posição calma e sólida.')).toBeInTheDocument()
    expect(
      within(screen.getByRole('region', { name: 'Variações do repertório' })).getByRole('button', { name: /Húngara/ }),
    ).toHaveTextContent('em treino')

    // a linha que a CPU joga é a da variação escolhida
    await playLine(app.user, ITALIANA, HUNGARA, 6)
    expect(screen.getByTestId('opening-cpu-why')).toHaveTextContent(HUNGARA.line[5]?.why ?? '')
    expect(pieceOn('e7')).toBe('bb')

    // o treino escolhido fica registrado como escolha da pessoa; o primeiro, como sorteio
    const started = (await store.listPending()).filter((event) => event.kind === 'opening.training_started')
    expect(started[0]?.payload).toMatchObject({ openingId: 'italiana', chosen: false })
    expect(started[started.length - 1]?.payload).toEqual({
      openingId: 'italiana',
      variationId: 'hungara',
      chosen: true,
    })
  })

  it('MAS-05 quando a CPU sorteia a variação, o Pip pensando diz o nome dela e o que ela tem de especial', async () => {
    await openTraining('italiana')
    const picked = shownVariation(ITALIANA)
    const sentence = screen.getByText(`Variação sorteada: ${picked.name}, ${picked.tip}.`)
    const bubble = sentence.closest('[role="status"]')
    expect(bubble).not.toBeNull()
    expect(bubble?.querySelector('[data-pip="pensando"] svg')).toHaveAttribute('aria-hidden', 'true')
    expect(document.querySelector('[data-pip="feliz"]')).toBeNull()
  })

  it('MAS-05 a frase do Pip de toda variação do repertório de verdade é uma frase só, de até 100 caracteres', () => {
    const variations = realContent().openings.flatMap((opening) => opening.variations)
    expect(variations.length).toBeGreaterThanOrEqual(18)
    for (const line of variations) {
      const sentence = t('aberturas.treino.pip.picked', { name: line.name, tip: line.tip })
      expect(sentence, line.id).toContain(line.name)
      expect(sentence, line.id).toContain(line.tip)
      expect(sentence.length, sentence).toBeLessThanOrEqual(PIP_SENTENCE_MAX)
      expect(sentence.slice(0, -1), sentence).not.toMatch(/[.!?]/)
    }
  })
})

describe('treino de abertura: os lances', () => {
  it('OPN-03 durante o treino a tela mostra o nome da variação e a linha jogada até ali', async () => {
    const app = await openTraining('italiana')
    await choose(app.user, GIUOCO)
    expect(screen.getByTestId('opening-variation')).toHaveTextContent('Variação: Giuoco Piano')
    expect(screen.queryByTestId('opening-line')).not.toBeInTheDocument()

    await play(app.user, 'e2e4')
    expect(screen.getByTestId('opening-line')).toHaveTextContent('Linha jogada 1. e4')
    await cpuPlayed(GIUOCO, 1)
    expect(screen.getByTestId('opening-line')).toHaveTextContent('Linha jogada 1. e4 e5')

    await playLine(app.user, ITALIANA, GIUOCO, 6)
    // a linha sai em notação PT-BR, com o último lance em destaque
    expect(screen.getByTestId('opening-line')).toHaveTextContent('Linha jogada 1. e4 e5 2. Cf3 Cc6 3. Bc4 Bc5')
    expect(screen.getByTestId('opening-line').querySelector('.cur')).toHaveTextContent('Bc5')
    expect(screen.getByTestId('opening-variation')).toHaveTextContent('Variação: Giuoco Piano')
  })

  it('OPN-04 o lance do livro mostra a explicação da ideia dele, com até 280 caracteres', async () => {
    const app = await openTraining('italiana')
    await choose(app.user, GIUOCO)
    await play(app.user, 'e2e4')

    expect(pieceOn('e4')).toBe('wp')
    expect(pieceOn('e2')).toBeNull()
    const card = screen.getByTestId('opening-you')
    expect(card).toHaveTextContent('Seu lance, e4.')
    const why = GIUOCO.line[0]?.why ?? ''
    expect(screen.getByTestId('opening-you-why')).toHaveTextContent(why)
    expect(screen.getByTestId('opening-you-why').textContent).toBe(why)
    expect(why.length).toBeGreaterThan(0)
    expect(why.length).toBeLessThanOrEqual(280)
  })

  it('OPN-04 o lance do livro digitado em notação PT-BR também vale', async () => {
    const app = await openTraining('italiana')
    await choose(app.user, GIUOCO)
    await typeMove(app.user, 'e4')
    await cpuPlayed(GIUOCO, 1)
    await typeMove(app.user, 'Cf3')
    expect(screen.getByTestId('opening-you')).toHaveTextContent('Seu lance, Cf3.')
    expect(screen.getByTestId('opening-you-why').textContent).toBe(GIUOCO.line[2]?.why)
    expect(pieceOn('f3')).toBe('wn')
  })

  it('OPN-04 texto digitado que não é lance pede para tentar de novo, sem mexer no treino', async () => {
    const app = await openTraining('italiana')
    await choose(app.user, GIUOCO)
    await typeMove(app.user, 'xyz')
    expect(screen.getByText('Não entendi esse lance. Tente algo como Cf3 ou g1f3.')).toBeInTheDocument()
    await typeMove(app.user, 'e5')
    expect(screen.getByText('Esse lance não é possível nesta posição.')).toBeInTheDocument()
    expect(screen.queryByTestId('opening-line')).not.toBeInTheDocument()
    expect(screen.queryByTestId('opening-off-book')).not.toBeInTheDocument()
  })

  it('OPN-06 o lance da CPU aparece com o porquê dele na variação, com até 280 caracteres', async () => {
    const app = await openTraining('italiana')
    await choose(app.user, GIUOCO)
    // antes do lance da pessoa a CPU ainda não jogou nada
    expect(screen.getByTestId('opening-cpu')).toHaveTextContent('A CPU responde depois do seu lance.')
    expect(screen.queryByTestId('opening-cpu-why')).not.toBeInTheDocument()

    await playLine(app.user, ITALIANA, GIUOCO, 6)
    const node = GIUOCO.line[5]
    expect(screen.getByTestId('opening-cpu')).toHaveTextContent('CPU jogou Bc5 (Giuoco Piano)')
    expect(screen.getByTestId('opening-cpu-why').textContent).toBe(node?.why)
    expect(node?.why.length).toBeLessThanOrEqual(280)
    expect(pieceOn('c5')).toBe('bb')
    expect(pieceOn('f8')).toBeNull()
    // o lance da pessoa continua explicado ao lado
    expect(screen.getByTestId('opening-you-why').textContent).toBe(GIUOCO.line[4]?.why)
  })

  it('OPN-06 a CPU responde sozinha, pouco depois do lance da pessoa', async () => {
    await openTraining('londres')
    const user = freezeTimers()
    await play(user, 'd2d4')
    expect(pieceOn('d5')).toBeNull()
    expect(screen.getByTestId('opening-turn')).toHaveTextContent('Vez da CPU')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(CPU_REPLY_MS)
    })
    expect(pieceOn('d5')).toBe('bp')
    expect(screen.getByTestId('opening-cpu')).toHaveTextContent('CPU jogou d5 (Linha principal)')
    expect(screen.getByTestId('opening-turn')).toHaveTextContent('Sua vez')
  })

  it('OPN-06 de Pretas, a CPU abre o jogo, o tabuleiro fica com as Pretas embaixo e o primeiro lance vem explicado', async () => {
    const app = await openTraining('siciliana')
    await choose(app.user, ALAPIN)
    await cpuPlayed(ALAPIN, 0)
    expect(screen.getByTestId('opening-cpu-why').textContent).toBe(ALAPIN.line[0]?.why)
    expect(pieceOn('e4')).toBe('wp')
    // as Pretas embaixo: a primeira casa da grade é h1
    expect(document.querySelector('[role="grid"] [data-sq]')?.getAttribute('data-sq')).toBe('h1')

    await play(app.user, 'c7c5')
    expect(screen.getByTestId('opening-you')).toHaveTextContent('Seu lance, c5.')
    await cpuPlayed(ALAPIN, 2)
    expect(screen.getByTestId('opening-cpu-why').textContent).toBe(ALAPIN.line[2]?.why)
    expect(screen.getByTestId('opening-line')).toHaveTextContent('Linha jogada 1. e4 c5 2. c3')
  })

  it('OPN-09 cada explicação na tela é o texto do mesmo nó do conteúdo, lance a lance', async () => {
    const app = await openTraining('italiana')
    for (const line of [GIUOCO, HUNGARA]) {
      await choose(app.user, line)
      const ucis = ucisOf(ITALIANA, line)
      for (const [index, node] of line.line.entries()) {
        const mine = trainingSideAt('white', index) === 'you'
        if (mine) await play(app.user, ucis[index] as string)
        else await cpuPlayed(line, index)
        const card = screen.getByTestId(mine ? 'opening-you' : 'opening-cpu')
        expect(card, `${line.id}#${index + 1}`).toHaveTextContent(sanPtBr(node.san))
        expect(screen.getByTestId(mine ? 'opening-you-why' : 'opening-cpu-why').textContent).toBe(node.why)
      }
    }
  })

  it('OPN-09 com o repertório de verdade, a tela mostra o lance e a explicação de cada nó de uma linha inteira', async () => {
    const opening = realContent().openings[0] as Opening
    const line = opening.variations[0] as OpeningVariation
    const app = await renderApp(`/app/aberturas/${opening.id}`, { content: realContent() })
    await skipLesson(app.user)
    await choose(app.user, line)

    const ucis = ucisOf(opening, line)
    for (const [index, node] of line.line.entries()) {
      const mine = trainingSideAt(opening.color, index) === 'you'
      if (mine) await play(app.user, ucis[index] as string)
      else await cpuPlayed(line, index)
      expect(node.why.length).toBeLessThanOrEqual(280)
      expect(screen.getByTestId(mine ? 'opening-you-why' : 'opening-cpu-why').textContent).toBe(node.why)
    }
    expect(await screen.findByRole('heading', { name: 'Resumo da linha' })).toBeInTheDocument()
  }, 60_000)

  it('UI-05 no treino, cada lance é anunciado em texto: o da pessoa e o da CPU', async () => {
    const app = await openTraining('italiana')
    await choose(app.user, GIUOCO)
    const training = startTraining('white', GIUOCO)
    const live = () => document.querySelector('[aria-live="polite"]:not([role])')?.textContent ?? ''

    await play(app.user, 'e2e4')
    expect(live()).toContain(describeMove(training?.moves[0] as never))
    expect(live()).toContain('Peão de e2 para e4')
    await cpuPlayed(GIUOCO, 1)
    expect(live()).toContain('Peão de e7 para e5')
  })
})

describe('treino de abertura: fora do livro', () => {
  it('OPN-05 um lance fora do repertório avisa que sai do livro, mostra o lance do livro com o motivo e oferece Desfazer e Continuar mesmo assim', async () => {
    const app = await openTraining('italiana')
    await choose(app.user, GIUOCO)
    await playLine(app.user, ITALIANA, GIUOCO, 2)

    await play(app.user, 'b1c3')
    const notice = screen.getByTestId('opening-off-book')
    expect(notice).toHaveAttribute('role', 'status')
    expect(notice).toHaveTextContent('Esse lance sai do livro.')
    // o lance do livro e o motivo dele, do mesmo nó do conteúdo
    expect(notice).toHaveTextContent('No livro: 2. Cf3.')
    expect(screen.getByTestId('opening-book-why').textContent).toBe(GIUOCO.line[2]?.why)
    expect(within(notice).getByRole('button', { name: 'Desfazer' })).toBeEnabled()
    expect(within(notice).getByRole('button', { name: 'Continuar mesmo assim' })).toBeEnabled()
    // o lance da pessoa fica no tabuleiro até ela decidir
    expect(pieceOn('c3')).toBe('wn')
    expect(screen.getByTestId('opening-turn')).toHaveTextContent('Fora do livro')
  })

  it('OPN-05 o aviso também vale para o primeiro lance e para quem joga de Pretas', async () => {
    const app = await openTraining('siciliana')
    await choose(app.user, ALAPIN)
    await cpuPlayed(ALAPIN, 0)
    await play(app.user, 'e7e5')
    expect(screen.getByTestId('opening-off-book')).toHaveTextContent('Esse lance sai do livro.')
    expect(screen.getByTestId('opening-off-book')).toHaveTextContent('No livro: 1... c5.')
    expect(screen.getByTestId('opening-book-why').textContent).toBe(ALAPIN.line[1]?.why)
  })

  it('OPN-05 fora do livro a CPU não responde e o tabuleiro não aceita outro lance', async () => {
    const app = await openTraining('italiana')
    await choose(app.user, GIUOCO)
    await playLine(app.user, ITALIANA, GIUOCO, 2)
    const user = freezeTimers()
    await play(user, 'b1c3')
    expect(screen.getByTestId('opening-off-book')).toBeInTheDocument()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(CPU_REPLY_MS * 4)
    })
    // a linha parou no último lance do livro e a CPU não jogou mais nada
    expect(screen.getByTestId('opening-line')).toHaveTextContent('Linha jogada 1. e4 e5')
    expect(screen.getByTestId('opening-line')).not.toHaveTextContent('2.')
    expect(screen.getByTestId('opening-cpu')).toHaveTextContent('CPU jogou e5 (Giuoco Piano)')
    expect(pieceOn('c6')).toBeNull()

    await play(user, 'g1f3')
    expect(pieceOn('g1')).toBe('wn')
    expect(screen.getByTestId('opening-off-book')).toBeInTheDocument()
    expect(app.path()).toBe('/app/aberturas/italiana')
  })

  it('OPN-05 "Desfazer" devolve a peça e o lance do livro segue valendo, sem penalidade', async () => {
    const app = await openTraining('italiana')
    await choose(app.user, GIUOCO)
    await playLine(app.user, ITALIANA, GIUOCO, 2)
    await play(app.user, 'b1c3')
    await app.user.click(screen.getByRole('button', { name: 'Desfazer' }))

    expect(pieceOn('b1')).toBe('wn')
    expect(pieceOn('c3')).toBeNull()
    expect(screen.queryByTestId('opening-off-book')).not.toBeInTheDocument()
    expect(screen.getByTestId('opening-turn')).toHaveTextContent('Sua vez')

    await play(app.user, 'g1f3')
    expect(screen.getByTestId('opening-you')).toHaveTextContent('Seu lance, Cf3.')
    await cpuPlayed(GIUOCO, 3)
    expect(screen.getByTestId('opening-line')).toHaveTextContent('Linha jogada 1. e4 e5 2. Cf3 Cc6')
  })

  it('OPN-05 "Continuar mesmo assim" encerra o treino com o resumo até ali, sem marcar a variação nem contar o dia', async () => {
    const app = await openTraining('italiana')
    await choose(app.user, GIUOCO)
    await playLine(app.user, ITALIANA, GIUOCO, 2)
    await play(app.user, 'b1c3')
    await app.user.click(screen.getByRole('button', { name: 'Continuar mesmo assim' }))

    expect(screen.getByRole('heading', { name: 'Resumo da linha' })).toBeInTheDocument()
    expect(screen.getByTestId('opening-summary-moves')).toHaveTextContent('Linha jogada 1. e4 e5')
    expect(screen.getByTestId('opening-summary-moves')).not.toHaveTextContent('Cc3')
    expect(screen.getByTestId('opening-result')).toHaveTextContent('Ainda não conta como vista')
    expect(screen.getByTestId('opening-turn')).toHaveTextContent('Treino encerrado')
    expect(screen.getByText('Treino encerrado fora do livro. A variação fica esperando por você.')).toBeInTheDocument()
    // o lance fora do livro saiu do tabuleiro
    expect(pieceOn('b1')).toBe('wn')
    expect(screen.getByRole('button', { name: 'Repetir esta variação' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Treinar outra variação' })).toBeInTheDocument()

    expect(screen.getByTestId('opening-seen')).toHaveTextContent('0 de 3 variações')
    expect(store.getSnapshot().openings.items.italiana?.seen).toEqual([])
    expect(store.getSnapshot().streak).toMatchObject({ current: 0, activeToday: false })
    const kinds = (await store.listPending()).map((event) => event.kind)
    expect(kinds).not.toContain('opening.line_completed')
  })
})

describe('treino de abertura: sair do repertório', () => {
  it('N6 o treino não sai do repertório sem avisar e sem explicar o desvio, em nenhum lance da pessoa', async () => {
    const app = await openTraining('italiana')
    await choose(app.user, GIUOCO)
    const ucis = ucisOf(ITALIANA, GIUOCO)
    for (const [index, uci] of ucis.entries()) {
      if (trainingSideAt(ITALIANA.color, index) === 'cpu') {
        await cpuPlayed(GIUOCO, index)
        continue
      }
      // um lance de torre ou de peão da coluna a nunca é o do livro nesta linha
      const off = index === 0 ? 'a2a3' : 'a2a4'
      await play(app.user, off)
      const notice = screen.getByTestId('opening-off-book')
      expect(notice).toHaveTextContent('Esse lance sai do livro.')
      expect(screen.getByTestId('opening-book-why').textContent).toBe(GIUOCO.line[index]?.why)
      await app.user.click(within(notice).getByRole('button', { name: 'Desfazer' }))
      await play(app.user, uci)
    }
    expect(screen.getByRole('heading', { name: 'Resumo da linha' })).toBeInTheDocument()
  })
})

describe('treino de abertura: o fim da linha', () => {
  it('OPN-07 no fim da linha aparece o resumo com os lances, as ideias-chave e os botões de repetir e de treinar outra', async () => {
    const app = await openTraining('italiana')
    await choose(app.user, GIUOCO)
    await playLine(app.user, ITALIANA, GIUOCO)

    expect(await screen.findByRole('heading', { name: 'Resumo da linha' })).toBeInTheDocument()
    expect(screen.getByTestId('opening-summary-moves')).toHaveTextContent(
      'Linha jogada 1. e4 e5 2. Cf3 Cc6 3. Bc4 Bc5 4. c3',
    )
    const ideas = within(screen.getByTestId('opening-ideas')).getAllByRole('listitem')
    expect(ideas.map((idea) => idea.textContent)).toEqual(GIUOCO.keyIdeas)
    expect(screen.getByRole('button', { name: 'Repetir esta variação' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Treinar outra variação' })).toBeEnabled()
    expect(screen.getByTestId('opening-turn')).toHaveTextContent('Linha concluída')
    // o último lance segue explicado, e o tabuleiro para de aceitar lances
    expect(screen.getByTestId('opening-you-why').textContent).toBe(GIUOCO.line[6]?.why)
    expect(screen.queryByLabelText('Digite o lance')).not.toBeInTheDocument()
  })

  it('OPN-07 "Repetir esta variação" recomeça a mesma linha do primeiro lance', async () => {
    const app = await openTraining('italiana')
    await choose(app.user, GIUOCO)
    await playLine(app.user, ITALIANA, GIUOCO)
    await app.user.click(await screen.findByRole('button', { name: 'Repetir esta variação' }))

    expect(screen.getByTestId('opening-variation')).toHaveTextContent('Variação: Giuoco Piano')
    expect(screen.queryByRole('heading', { name: 'Resumo da linha' })).not.toBeInTheDocument()
    expect(pieceOn('e2')).toBe('wp')
    expect(pieceOn('e4')).toBeNull()
    expect(screen.getByTestId('opening-turn')).toHaveTextContent('Sua vez')
    await play(app.user, 'e2e4')
    expect(screen.getByTestId('opening-you')).toHaveTextContent('Seu lance, e4.')
  })

  it('OPN-07 "Treinar outra variação" no resumo começa uma variação diferente', async () => {
    const app = await openTraining('italiana')
    await choose(app.user, GIUOCO)
    await playLine(app.user, ITALIANA, GIUOCO)
    await app.user.click(await screen.findByRole('button', { name: 'Treinar outra variação' }))

    expect(shownVariation(ITALIANA).id).not.toBe('giuoco-piano')
    expect(screen.queryByRole('heading', { name: 'Resumo da linha' })).not.toBeInTheDocument()
    expect(pieceOn('e2')).toBe('wp')
  })

  it('OPN-08 concluir a linha marca a variação como vista e conta uma atividade do dia', async () => {
    const app = await openTraining('italiana')
    await choose(app.user, GIUOCO)
    expect(screen.getByTestId('opening-seen')).toHaveTextContent('0 de 3 variações')
    await playLine(app.user, ITALIANA, GIUOCO)

    expect(await screen.findByTestId('opening-streak')).toHaveTextContent('1 dia seguido')
    expect(screen.getByTestId('opening-result')).toHaveTextContent('Variação vista')
    expect(screen.getByTestId('opening-seen')).toHaveTextContent('1 de 3 variações')
    expect(screen.getByText('Linha concluída! Hoje já conta na sua sequência.')).toBeInTheDocument()
    expect(store.getSnapshot().openings.items.italiana).toMatchObject({ seen: ['giuoco-piano'], total: 3 })
    expect(store.getSnapshot().openings.seen).toBe(1)
    expect(store.getSnapshot().streak).toMatchObject({ current: 1, activeToday: true })

    // no repertório, a variação concluída aparece como vista quando outra entra em treino
    await choose(app.user, HUNGARA)
    const list = screen.getByRole('region', { name: 'Variações do repertório' })
    expect(within(list).getByRole('button', { name: /Giuoco Piano/ })).toHaveTextContent('vista')
    expect(within(list).getByRole('button', { name: /Húngara/ })).toHaveTextContent('em treino')
    expect(within(list).getByRole('button', { name: /Dois Cavalos/ })).toHaveTextContent('nova')
  })

  it('OPN-08 repetir a mesma variação não a conta duas vezes, e uma segunda variação soma', async () => {
    const app = await openTraining('italiana')
    await choose(app.user, GIUOCO)
    await playLine(app.user, ITALIANA, GIUOCO)
    await screen.findByTestId('opening-streak')
    await app.user.click(screen.getByRole('button', { name: 'Repetir esta variação' }))
    await playLine(app.user, ITALIANA, GIUOCO)
    await screen.findByTestId('opening-streak')
    expect(screen.getByTestId('opening-seen')).toHaveTextContent('1 de 3 variações')

    await choose(app.user, HUNGARA)
    await playLine(app.user, ITALIANA, HUNGARA)
    await screen.findByTestId('opening-streak')
    expect(screen.getByTestId('opening-seen')).toHaveTextContent('2 de 3 variações')
    // três linhas no mesmo dia continuam sendo um dia de sequência
    expect(screen.getByTestId('opening-streak')).toHaveTextContent('1 dia seguido')
    expect(store.getSnapshot().openings.items.italiana?.seen).toEqual(['giuoco-piano', 'hungara'])
  })

  it('OPN-08 quando o último lance da linha é da CPU, a linha também é concluída e contada', async () => {
    const app = await openTraining('londres')
    const line = fixtureVariation('londres', 'principal')
    await playLine(app.user, fixtureOpening('londres'), line)
    // o quarto e último lance desta linha é das Pretas, a CPU
    expect(screen.getByTestId('opening-cpu-why').textContent).toBe(line.line[3]?.why)
    expect(await screen.findByTestId('opening-streak')).toHaveTextContent('1 dia seguido')
    expect(screen.getByTestId('opening-seen')).toHaveTextContent('1 de 1 variação')
    expect(screen.getByTestId('opening-summary-moves')).toHaveTextContent('Linha jogada 1. d4 d5 2. Bf4 Cf6')
  })

  it('OPN-08 se a gravação falha, a variação não aparece como vista e a tela oferece tentar de novo', async () => {
    const app = await openTraining('italiana')
    await choose(app.user, GIUOCO)
    const append = store.appendEvent.bind(store)
    const spy = vi
      .spyOn(store, 'appendEvent')
      .mockImplementation(((kind: never, payload: never) =>
        kind === 'opening.line_completed' ? Promise.reject(new Error('disco cheio')) : append(kind, payload)) as never)
    await playLine(app.user, ITALIANA, GIUOCO)

    expect(await screen.findByText('Não deu para guardar o treino neste aparelho.')).toBeInTheDocument()
    expect(screen.getByTestId('opening-result')).toHaveTextContent('Ainda não conta como vista')
    expect(screen.getByTestId('opening-seen')).toHaveTextContent('0 de 3 variações')
    expect(screen.queryByTestId('opening-streak')).not.toBeInTheDocument()

    spy.mockRestore()
    await app.user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByTestId('opening-streak')).toHaveTextContent('1 dia seguido')
    expect(screen.getByTestId('opening-seen')).toHaveTextContent('1 de 3 variações')
  })
})

describe('treino de abertura: carga e layout', () => {
  it('MAS-08 abertura que não existe: o Pip diz o porquê e leva de volta à lista', async () => {
    const app = await renderApp('/app/aberturas/nao-existe', { content: openingsContent() })
    expect(await screen.findByText('Não achei essa abertura, mas o repertório tem outras esperando.')).toHaveAttribute(
      'role',
      'status',
    )
    await app.user.click(screen.getByRole('link', { name: 'Ver as aberturas' }))
    expect(app.path()).toBe('/app/aberturas')
  })

  it('UI-08 se a abertura não carrega, a tela mostra o erro com "Tentar de novo" e abre o treino ao tentar', async () => {
    const api = installFakeApi(openingsContent())
    api.fail('/v1/content/openings/italiana', 503)
    const app = await renderApp('/app/aberturas/italiana', { api })
    const retry = await screen.findByRole('button', { name: 'Tentar de novo' })
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()

    api.fail('/v1/content/openings/italiana', null)
    await app.user.click(retry)
    await skipLesson(app.user)
    expect(screen.getByTestId('opening-variation')).toBeInTheDocument()
    expect(screen.getByRole('grid', { name: /Abertura Abertura Italiana, variação/ })).toBeInTheDocument()
  })

  it('OPN-03 no desktop o treino tem o tabuleiro e o painel com a variação, a linha e o repertório', async () => {
    mockMatchMedia(WIDE_QUERY, true)
    const app = await openTraining('italiana')
    await choose(app.user, GIUOCO)
    await playLine(app.user, ITALIANA, GIUOCO, 2)
    expect(await screen.findByRole('complementary', { name: 'Barra lateral' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Abertura Italiana' })).toBeInTheDocument()
    expect(screen.getByText('Você joga de Brancas')).toBeInTheDocument()
    expect(screen.getByTestId('opening-variation')).toHaveTextContent('Variação: Giuoco Piano')
    expect(screen.getByTestId('opening-line')).toHaveTextContent('Linha jogada 1. e4 e5')
    const list = screen.getByRole('region', { name: 'Variações do repertório' })
    expect(within(list).getAllByRole('button')).toHaveLength(3)
    expect(within(list).getByText('a CPU não repete a anterior')).toBeInTheDocument()
  })
})
