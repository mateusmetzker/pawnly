import { describeMove, positionFromFen, toneProblem, tryUci } from '@pawnly/core'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { store } from '../../lib/store'
import { content, freezeTimers, pieceOn, playMove, renderApp, square, typeMove } from '../../test/harness'

const peao = () => {
  const lesson = content().lessons['o-peao']
  if (!lesson) throw new Error('a lição o-peao saiu do conteúdo')
  return lesson
}
const cavalo = () => {
  const lesson = content().lessons['o-cavalo']
  if (!lesson) throw new Error('a lição o-cavalo saiu do conteúdo')
  return lesson
}

function stepOf(lesson: ReturnType<typeof peao>, index: number) {
  const step = lesson.steps[index]
  if (!step) throw new Error(`a lição ${lesson.id} não tem o passo ${index + 1}`)
  return step
}

/** A frase que o leitor de tela ouve para o primeiro lance esperado do passo. */
function spoken(lesson: ReturnType<typeof peao>, index: number): string {
  const step = stepOf(lesson, index)
  const position = positionFromFen(step.fen)
  if (!position.ok) throw new Error('FEN inválido no conteúdo')
  const played = tryUci(position.pos, step.expected[0] ?? '')
  if (!played.ok) throw new Error('lance esperado ilegal no conteúdo')
  return describeMove(played.move)
}

async function openLesson(id: string, options?: Parameters<typeof renderApp>[1]) {
  const app = await renderApp(`/app/licao/${id}`, options)
  await screen.findByRole('grid')
  return app
}

/** Abre a lição do cavalo como alguém que já concluiu a do peão, que vem antes na trilha. */
async function openKnightLesson() {
  return openLesson('o-cavalo', {
    seed: async (seedStore) => {
      await seedStore.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    },
  })
}

type User = Awaited<ReturnType<typeof renderApp>>['user']

/** Joga o lance esperado do passo atual; na promoção, escolhe a peça no seletor. */
async function playExpected(app: { user: User }, lesson: ReturnType<typeof peao>, index: number) {
  const uci = stepOf(lesson, index).expected[0] ?? ''
  await playMove(app.user, uci.slice(0, 2), uci.slice(2, 4))
  if (uci.length === 5) {
    const names: Record<string, string> = { q: 'Dama', r: 'Torre', b: 'Bispo', n: 'Cavalo' }
    await app.user.click(await screen.findByRole('button', { name: names[uci.charAt(4)] }))
  }
}

async function completeLesson(app: { user: User }, lesson: ReturnType<typeof peao>) {
  for (let index = 0; index < lesson.steps.length; index++) {
    await screen.findByText(`Passo ${index + 1} de ${lesson.steps.length}`)
    await playExpected(app, lesson, index)
  }
  await screen.findByRole('heading', { name: 'Lição concluída' })
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('tela da lição', () => {
  it('LES-02 ao abrir uma lição disponível mostra o tabuleiro, a instrução do passo e o contador', async () => {
    await openLesson('o-peao')
    const lesson = peao()
    expect(screen.getByRole('heading', { name: lesson.title })).toBeInTheDocument()
    expect(screen.getByRole('grid', { name: `Lição ${lesson.title}, passo 1` })).toBeInTheDocument()
    expect(screen.getByText(stepOf(lesson, 0).instruction)).toBeInTheDocument()
    expect(screen.getByTestId('lesson-step')).toHaveTextContent(`Passo 1 de ${lesson.steps.length}`)
    // o tabuleiro desenha a posição do passo: o peão branco em e2 e os dois reis
    expect(pieceOn('e2')).toBe('wp')
    expect(pieceOn('e1')).toBe('wk')
    expect(pieceOn('e8')).toBe('bk')
  })

  it('LES-02 o contador acompanha o passo: no segundo passo diz "Passo 2 de 4"', async () => {
    const app = await openLesson('o-peao')
    const lesson = peao()
    await playExpected(app, lesson, 0)
    expect(await screen.findByText(`Passo 2 de ${lesson.steps.length}`)).toBeInTheDocument()
    expect(screen.getByText(stepOf(lesson, 1).instruction)).toBeInTheDocument()
    expect(screen.queryByText(stepOf(lesson, 0).instruction)).not.toBeInTheDocument()
  })

  it('LES-03 o lance esperado marca o passo e avança para o próximo em até 500 ms', async () => {
    await openLesson('o-peao')
    const lesson = peao()
    const user = freezeTimers()

    await playExpected({ user }, lesson, 0)
    // na hora do lance: a peça anda e o passo ainda é o primeiro
    expect(pieceOn('e4')).toBe('wp')
    expect(pieceOn('e2')).toBeNull()
    expect(screen.getByTestId('lesson-step')).toHaveTextContent('Passo 1 de 4')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500)
    })
    expect(screen.getByTestId('lesson-step')).toHaveTextContent('Passo 2 de 4')
    expect(screen.getByText(stepOf(lesson, 1).instruction)).toBeInTheDocument()

    vi.useRealTimers()
    // o passo concluído ficou gravado no aparelho
    await waitFor(() => expect(store.getSnapshot().lessons.items['o-peao']).toMatchObject({ step: 1 }))
  })

  it('LES-03 antes do tempo de avanço o passo seguinte ainda não está na tela', async () => {
    await openLesson('o-peao')
    const user = freezeTimers()
    await playExpected({ user }, peao(), 0)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100)
    })
    expect(screen.getByTestId('lesson-step')).toHaveTextContent('Passo 1 de 4')
  })

  it('LES-04 um lance legal que não é o esperado devolve a peça, mostra a dica e mantém o passo', async () => {
    const app = await openLesson('o-peao')
    const lesson = peao()
    const before = store.getSnapshot()

    await playMove(app.user, 'e2', 'e3')

    expect(pieceOn('e2')).toBe('wp')
    expect(pieceOn('e3')).toBeNull()
    const hint = stepOf(lesson, 0).hint
    expect(hint.length).toBeLessThanOrEqual(140)
    expect(screen.getByText(hint)).toBeInTheDocument()
    expect(screen.getByTestId('lesson-step')).toHaveTextContent('Passo 1 de 4')
    // sem penalidade: nada foi registrado e o progresso é o mesmo
    expect(store.getSnapshot()).toEqual(before)
    expect(store.getStatus().pending).toBe(0)
  })

  it('LES-04 um gesto para uma casa aonde a peça não chega também devolve a peça e mostra a dica', async () => {
    const app = await openKnightLesson()
    const lesson = cavalo()
    const before = store.getSnapshot()
    const pending = store.getStatus().pending

    await playMove(app.user, 'g1', 'g3')

    expect(pieceOn('g1')).toBe('wn')
    expect(pieceOn('g3')).toBeNull()
    expect(screen.getByText(stepOf(lesson, 0).hint)).toBeInTheDocument()
    expect(screen.getByTestId('lesson-step')).toHaveTextContent('Passo 1 de 4')
    expect(store.getSnapshot()).toEqual(before)
    expect(store.getStatus().pending).toBe(pending)
  })

  it('LES-04 depois da dica a pessoa joga o lance certo e segue, sem perder nada', async () => {
    const app = await openLesson('o-peao')
    const lesson = peao()
    await playMove(app.user, 'e2', 'e3')
    expect(screen.getByText(stepOf(lesson, 0).hint)).toBeInTheDocument()
    await playExpected(app, lesson, 0)
    expect(await screen.findByText('Passo 2 de 4')).toBeInTheDocument()
  })

  it('LES-04 o botão Dica mostra a dica do passo sem mexer no tabuleiro', async () => {
    const app = await openKnightLesson()
    const lesson = cavalo()
    await app.user.click(screen.getByRole('button', { name: 'Dica' }))
    expect(screen.getByText(stepOf(lesson, 0).hint)).toBeInTheDocument()
    expect(pieceOn('g1')).toBe('wn')
    expect(document.querySelector('.tgt')).not.toBeNull()

    await app.user.click(screen.getByRole('button', { name: 'Refazer' }))
    expect(screen.queryByText(stepOf(lesson, 0).hint)).not.toBeInTheDocument()
    expect(document.querySelector('.tgt')).toBeNull()
  })

  it('LES-05 ao terminar o último passo a lição fica concluída, a próxima é liberada e o dia conta uma atividade', async () => {
    const app = await openLesson('o-peao')
    expect(store.getSnapshot().lessons.items['o-cavalo']).toMatchObject({ state: 'locked', requires: 'o-peao' })

    await completeLesson(app, peao())

    const snapshot = store.getSnapshot()
    expect(snapshot.lessons.items['o-peao']).toMatchObject({ state: 'done' })
    expect(snapshot.lessons.items['o-cavalo']).toMatchObject({ state: 'available', requires: null })
    expect(snapshot.streak).toEqual({ current: 1, best: 1, activeToday: true })
    expect(screen.getByTestId('lesson-streak')).toHaveTextContent('1 dia seguido')

    // a tela oferece a lição que acabou de ser liberada
    const next = screen.getByRole('link', { name: `Próxima lição: ${cavalo().title}` })
    await app.user.click(next)
    expect(app.path()).toBe('/app/licao/o-cavalo')
    expect(await screen.findByText(stepOf(cavalo(), 0).instruction)).toBeInTheDocument()
    expect(screen.getByTestId('lesson-step')).toHaveTextContent('Passo 1 de 4')
  })

  it('LES-05 a lição concluída continua concluída ao reabrir o app', async () => {
    const app = await openLesson('o-peao')
    await completeLesson(app, peao())
    app.unmount()

    await renderApp('/app/trilha')
    const row = await screen.findByRole('link', { name: new RegExp(peao().title) })
    expect(row).toHaveTextContent('concluída')
    expect(screen.getByRole('link', { name: new RegExp(cavalo().title) })).toHaveTextContent('disponível')
  })

  it('LES-05 abrir pelo endereço uma lição bloqueada diz qual lição vem antes, em vez do tabuleiro', async () => {
    const app = await renderApp('/app/licao/o-cavalo')
    expect(await screen.findByText(`Antes desta lição vem "${peao().title}". Vamos por ela?`)).toBeInTheDocument()
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
    await app.user.click(screen.getByRole('link', { name: `Ir para "${peao().title}"` }))
    expect(app.path()).toBe('/app/licao/o-peao')
  })

  it('LES-03 reabrir a lição em andamento volta ao passo em que ela parou', async () => {
    const app = await openLesson('o-peao')
    const lesson = peao()
    await playExpected(app, lesson, 0)
    await screen.findByText('Passo 2 de 4')
    await playExpected(app, lesson, 1)
    await screen.findByText('Passo 3 de 4')
    app.unmount()

    await openLesson('o-peao')
    expect(screen.getByTestId('lesson-step')).toHaveTextContent('Passo 3 de 4')
    expect(screen.getByText(stepOf(lesson, 2).instruction)).toBeInTheDocument()
  })

  it('PRG-02 concluir duas lições no mesmo dia deixa a sequência em 1', async () => {
    const app = await openLesson('o-peao')
    await completeLesson(app, peao())
    await app.user.click(screen.getByRole('link', { name: `Próxima lição: ${cavalo().title}` }))
    await completeLesson(app, cavalo())

    expect(store.getSnapshot().lessons.done).toBe(2)
    expect(store.getSnapshot().streak).toEqual({ current: 1, best: 1, activeToday: true })
    expect(screen.getByTestId('lesson-streak')).toHaveTextContent('1 dia seguido')
  })
})

describe('tela da lição: o Pip', () => {
  it('MAS-03 no lance esperado aparece o Pip feliz com uma frase de até 100 caracteres', async () => {
    const app = await openKnightLesson()
    const success = stepOf(cavalo(), 0).success

    await playExpected(app, cavalo(), 0)

    const balloon = screen.getByText(success).closest('[role="status"]')
    if (!(balloon instanceof HTMLElement)) throw new Error('a frase do Pip não está num status')
    expect(success.length).toBeLessThanOrEqual(100)
    expect(balloon.querySelector('[data-pip="feliz"]')).not.toBeNull()
    expect(within(balloon).getAllByText(success)).toHaveLength(1)
  })

  it('MAS-04 no lance errado aparece o Pip pensando com a dica do passo, sem palavra de culpa', async () => {
    const app = await openKnightLesson()
    const hint = stepOf(cavalo(), 0).hint
    const before = store.getSnapshot()

    await playMove(app.user, 'g1', 'h3')

    const balloon = screen.getByText(hint).closest('[role="status"]')
    if (!(balloon instanceof HTMLElement)) throw new Error('a dica do Pip não está num status')
    expect(balloon.querySelector('[data-pip="pensando"]')).not.toBeNull()
    expect(balloon.querySelector('[data-pip="errou"]')).toBeNull()
    expect(toneProblem(hint)).toBeNull()
    // sem penalidade: o progresso é o mesmo de antes do lance
    expect(store.getSnapshot()).toEqual(before)
  })

  it('MAS-10 todo desenho do Pip é decorativo e a frase dele é texto anunciado como status', async () => {
    const app = await openKnightLesson()
    await playMove(app.user, 'g1', 'h3')
    const hint = stepOf(cavalo(), 0).hint

    const drawings = document.querySelectorAll('svg.pip')
    expect(drawings.length).toBeGreaterThan(0)
    for (const drawing of drawings) expect(drawing).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByText(hint).closest('[role="status"]')).not.toBeNull()
  })
})

describe('tela da lição: teclado, lance digitado e leitor de tela', () => {
  it('UI-05 a pessoa joga o lance só com o teclado no tabuleiro', async () => {
    const app = await openLesson('o-peao')
    const from = square('e2')
    from.focus()
    await app.user.keyboard('{Enter}')
    // duas casas para cima: e3, e4
    await app.user.keyboard('{ArrowUp}{ArrowUp}')
    expect(document.activeElement).toBe(square('e4'))
    await app.user.keyboard('{Enter}')

    expect(pieceOn('e4')).toBe('wp')
    expect(await screen.findByText('Passo 2 de 4')).toBeInTheDocument()
  })

  it('UI-05 a pessoa joga digitando o lance, em notação PT-BR ou em coordenadas', async () => {
    const app = await openKnightLesson()
    await typeMove(app.user, 'Cf3')
    expect(await screen.findByText('Passo 2 de 4')).toBeInTheDocument()
    await typeMove(app.user, 'f3e5')
    expect(await screen.findByText('Passo 3 de 4')).toBeInTheDocument()
  })

  it('UI-05 lance digitado que não é o esperado mostra a dica; texto que não é lance pede para tentar de novo', async () => {
    const app = await openKnightLesson()
    await typeMove(app.user, 'Ch3')
    expect(screen.getByText(stepOf(cavalo(), 0).hint)).toBeInTheDocument()
    expect(pieceOn('g1')).toBe('wn')

    await typeMove(app.user, 'cavalo pula')
    expect(screen.getByText('Não entendi esse lance. Tente algo como Cf3 ou g1f3.')).toBeInTheDocument()
    expect(screen.getByTestId('lesson-step')).toHaveTextContent('Passo 1 de 4')
  })

  it('UI-05 cada lance é anunciado em texto para leitores de tela', async () => {
    const app = await openKnightLesson()
    await playExpected(app, cavalo(), 0)
    const phrase = spoken(cavalo(), 0)
    expect(phrase).toBe('Cavalo de g1 para f3')
    const live = [...document.querySelectorAll('[aria-live]')].filter((region) => region.textContent?.includes(phrase))
    expect(live).toHaveLength(1)
  })
})

describe('tela da lição: retomar de onde parou', () => {
  it('LES-07 reabrir a lição em andamento retoma no mesmo passo, com a posição e a instrução dele', async () => {
    const app = await openLesson('o-peao')
    const lesson = peao()
    await playExpected(app, lesson, 0)
    await screen.findByText('Passo 2 de 4')
    await playExpected(app, lesson, 1)
    await screen.findByText('Passo 3 de 4')
    app.unmount()

    await openLesson('o-peao')
    expect(screen.getByTestId('lesson-step')).toHaveTextContent('Passo 3 de 4')
    expect(screen.getByText(stepOf(lesson, 2).instruction)).toBeInTheDocument()
    // o tabuleiro é o do terceiro passo: o peão branco em e4 diante do peão preto em d5
    expect(pieceOn('e4')).toBe('wp')
    expect(pieceOn('d5')).toBe('bp')
  })

  it('LES-07 a trilha mostra o passo em que a lição parou, e abrir por ela retoma nele', async () => {
    const app = await openLesson('o-peao')
    await playExpected(app, peao(), 0)
    await screen.findByText('Passo 2 de 4')
    app.unmount()

    const again = await renderApp('/app/trilha')
    const row = await screen.findByRole('link', { name: new RegExp(peao().title) })
    expect(row).toHaveTextContent('passo 2 de 4')
    await again.user.click(row)
    expect(await screen.findByTestId('lesson-step')).toHaveTextContent('Passo 2 de 4')
    expect(screen.getByText(stepOf(peao(), 1).instruction)).toBeInTheDocument()
  })

  it('LES-07 errar um lance ou pedir a dica não muda o passo guardado', async () => {
    const app = await openLesson('o-peao')
    await playExpected(app, peao(), 0)
    await screen.findByText('Passo 2 de 4')
    await playMove(app.user, 'e4', 'e3')
    await app.user.click(screen.getByRole('button', { name: 'Dica' }))
    app.unmount()

    await openLesson('o-peao')
    expect(screen.getByTestId('lesson-step')).toHaveTextContent('Passo 2 de 4')
  })

  it('LES-07 sair no primeiro passo, sem jogar, reabre no primeiro passo', async () => {
    const app = await openLesson('o-peao')
    app.unmount()
    await openLesson('o-peao')
    expect(screen.getByTestId('lesson-step')).toHaveTextContent('Passo 1 de 4')
  })

  it('LES-07 cada lição guarda o seu passo: avançar numa não mexe na outra', async () => {
    const app = await openKnightLesson()
    await playExpected(app, cavalo(), 0)
    await screen.findByText('Passo 2 de 4')
    await playExpected(app, cavalo(), 1)
    await screen.findByText('Passo 3 de 4')
    app.unmount()

    // a lição do peão, já concluída, recomeça do primeiro passo; a do cavalo segue no terceiro
    await openLesson('o-peao')
    expect(screen.getByTestId('lesson-step')).toHaveTextContent('Passo 1 de 4')
    cleanup()
    await openLesson('o-cavalo')
    expect(screen.getByTestId('lesson-step')).toHaveTextContent('Passo 3 de 4')
  })
})

describe('tela da lição: os passos da lição', () => {
  function stepRows(): HTMLElement[] {
    return within(screen.getByRole('list')).getAllByRole('listitem')
  }

  it('LES-02 a lista "Nesta lição" mostra os passos pelo nome e marca o passo atual', async () => {
    await openKnightLesson()
    expect(screen.getByRole('heading', { name: /Nesta lição/ })).toHaveTextContent('4 min')
    const rows = stepRows()
    expect(rows.map((item) => item.textContent)).toEqual([
      '1Salte em L',
      '2O cavalo captura do mesmo jeito que anda',
      '3Na borda o cavalo tem poucas casas',
      '4Garfo',
    ])
    expect(rows.map((item) => item.querySelector('[aria-current="step"]') !== null)).toEqual([
      true,
      false,
      false,
      false,
    ])
  })

  it('LES-03 o passo concluído ganha o visto na lista e o seguinte vira o atual', async () => {
    const app = await openKnightLesson()
    await playExpected(app, cavalo(), 0)
    await screen.findByText('Passo 2 de 4')
    const rows = stepRows()
    expect(rows[0]?.querySelector('.les')).toHaveClass('done')
    expect(rows.map((item) => item.querySelector('[aria-current="step"]') !== null)).toEqual([
      false,
      true,
      false,
      false,
    ])
  })
})

/** O traço da coroa do Pip vitória (`ui/Pip/shapes.tsx`). */
const CROWN = 'M42 16L45 2l8 8 7-10 7 10 8-8 3 14z'

describe('tela da lição: bloqueio e comemoração', () => {
  it('LES-06 abrir pelo endereço uma lição bloqueada mais adiante diz qual vem antes e leva à que dá para fazer', async () => {
    const app = await renderApp('/app/licao/a-torre')
    expect(
      await screen.findByText(`Antes desta lição vem "${cavalo().title}". A sua próxima é "${peao().title}".`),
    ).toBeInTheDocument()
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
    await app.user.click(screen.getByRole('link', { name: `Ir para "${peao().title}"` }))
    expect(app.path()).toBe('/app/licao/o-peao')
    expect(await screen.findByRole('grid')).toBeInTheDocument()
  })

  it('MAS-06 ao terminar a última lição de um nível da trilha aparece o Pip vitória, de coroa', async () => {
    const app = await openKnightLesson()
    expect(document.querySelector('[data-pip="vitoria"]')).toBeNull()

    await completeLesson(app, cavalo())

    const sentence = await screen.findByText('Você concluiu o nível Iniciante da trilha. Que conquista!')
    expect(sentence).toHaveAttribute('role', 'status')
    const crowned = sentence.closest('.celeb')?.querySelector('[data-pip="vitoria"] svg')
    expect(crowned).toHaveAttribute('aria-hidden', 'true')
    // a coroa do kit: cinco pontas acima da cabeça do Pip
    expect(crowned?.querySelector(`path[d="${CROWN}"]`)).not.toBeNull()
    // a lição seguinte, do nível de cima, já está liberada
    expect(screen.getByRole('link', { name: 'Próxima lição: A torre' })).toBeInTheDocument()
  })

  it('MAS-06 concluir uma lição que não fecha o nível não mostra a coroa', async () => {
    const app = await openLesson('o-peao')
    await completeLesson(app, peao())
    expect(screen.getByRole('heading', { name: 'Lição concluída' })).toBeInTheDocument()
    expect(document.querySelector('[data-pip="vitoria"]')).toBeNull()
  })

  it('MAS-06 a comemoração some quando a pessoa toca em Continuar', async () => {
    const app = await openKnightLesson()
    await completeLesson(app, cavalo())
    await screen.findByText('Você concluiu o nível Iniciante da trilha. Que conquista!')
    await app.user.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(document.querySelector('[data-pip="vitoria"]')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Lição concluída' })).toBeInTheDocument()
  })
})

describe('tela da lição: errar ensina', () => {
  it('CLB-05 o passo anterior volta um passo, e não há o que voltar no primeiro', async () => {
    const app = await openLesson('o-peao')
    const back = screen.getByRole('button', { name: 'Passo anterior' })
    expect(back).toBeDisabled()
    await playExpected(app, peao(), 0)
    await screen.findByText('Passo 2 de 4')
    await app.user.click(screen.getByRole('button', { name: 'Passo anterior' }))
    expect(screen.getByTestId('lesson-step')).toHaveTextContent('Passo 1 de 4')
  })
})
