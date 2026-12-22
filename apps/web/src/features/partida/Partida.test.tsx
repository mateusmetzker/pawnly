import { CPU_MIN_THINK_MS, type GameDoc, levelInfo, START_FEN } from '@pawnly/core'
import { act, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { type EngineScript, ScriptedTransport, setEngineFactory, UciEngine } from '../../lib/engine'
import { store } from '../../lib/store'
import { freezeTimers, pieceOn, playMove, renderApp, typeMove } from '../../test/harness'
import { FIFTY_MOVES, FOOL_MATE, INSUFFICIENT_MATERIAL, SCHOLAR_MATE, STALEMATE, THREEFOLD } from './test-games'

type App = Awaited<ReturnType<typeof renderApp>>
type User = App['user']

const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'

/**
 * Põe motores roteirizados no lugar do Stockfish: o primeiro motor que a tela
 * criar usa o primeiro roteiro, o segundo ("Tentar de novo") usa o seguinte, e
 * o último vale para os demais. Devolve os transportes, para o teste ler o que
 * cada motor ouviu.
 */
function scriptEngines(...scripts: EngineScript[]): ScriptedTransport[] {
  const transports: ScriptedTransport[] = []
  setEngineFactory(() => {
    const transport = new ScriptedTransport(scripts[Math.min(transports.length, scripts.length - 1)])
    transports.push(transport)
    return new UciEngine(transport)
  })
  return transports
}

/** O que os motores ouviram depois da carga, na ordem. */
function heard(transports: ScriptedTransport[]): string[] {
  return transports.flatMap((transport) => transport.sent).filter((line) => line !== 'uci' && line !== 'isready')
}

/** Uma partida salva no aparelho, com os lances dados. */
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

async function openSaved(doc: GameDoc): Promise<App> {
  const app = await renderApp('/app/jogar', { seed: (seedStore) => seedStore.gameDoc.save(doc) })
  await screen.findByRole('grid')
  return app
}

interface Choice {
  color?: 'Brancas' | 'Pretas' | 'Aleatório'
  level?: number
}

/** Do vazio até a partida: abre a escolha, marca cor e nível e começa. */
async function startGame({ color = 'Brancas', level = 1 }: Choice = {}): Promise<App> {
  const app = await renderApp('/app/jogar')
  await app.user.click(await screen.findByRole('button', { name: 'Jogar contra o computador' }))
  await app.user.click(screen.getByRole('button', { name: color }))
  await app.user.click(screen.getByRole('button', { name: `Rating ${levelInfo(level).label}` }))
  await app.user.click(screen.getByRole('button', { name: 'Começar a partida' }))
  await screen.findByRole('grid')
  return app
}

/** Joga os lances da pessoa em ordem, esperando a resposta da CPU entrar na lista entre um e outro. */
async function playLine(user: User, line: string[], humanColor: 'white' | 'black' = 'white'): Promise<void> {
  const mine = humanColor === 'white' ? 0 : 1
  const before = Number(screen.getByTestId('game-moves').getAttribute('data-plies'))
  for (const [index, uci] of line.entries()) {
    if (index % 2 === mine) {
      await playMove(user, uci.slice(0, 2), uci.slice(2, 4))
    } else {
      await waitFor(() =>
        expect(screen.getByTestId('game-moves')).toHaveAttribute('data-plies', String(before + index + 1)),
      )
    }
  }
}

/** As respostas da CPU de uma partida inteira: os lances do lado que a pessoa não joga. */
function cpuMoves(line: string[], humanColor: 'white' | 'black' = 'white'): string[] {
  return line.filter((_, index) => index % 2 === (humanColor === 'white' ? 1 : 0))
}

function movesText(): string {
  return (screen.getByTestId('game-moves').textContent ?? '').replace(/\s+/g, ' ').trim()
}

function notice(): string {
  return screen.getByTestId('game-notice').textContent ?? ''
}

async function savedMoves(): Promise<string[] | undefined> {
  return (await store.gameDoc.load())?.moves
}

/** Anda o relógio falso, deixando a tela reagir. */
async function advance(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

afterEach(() => {
  setEngineFactory(null)
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('tela vazia', () => {
  it('MAS-08 sem partida salva, mostra o Pip, uma frase que diz o porquê e um botão de ação', async () => {
    scriptEngines({})
    const app = await renderApp('/app/jogar')
    const sentence = await screen.findByText('Nenhuma partida por aqui ainda, vamos jogar a primeira?')
    expect(sentence).toHaveAttribute('role', 'status')
    expect(screen.getByText('Nenhuma partida salva')).toBeInTheDocument()
    expect(document.querySelectorAll('svg.pip')).toHaveLength(1)
    expect(document.querySelector('svg.pip')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.queryByRole('grid')).toBeNull()

    // uma ação só, e ela leva a jogar
    const main = document.querySelector('main') as HTMLElement
    const actions = within(main).getAllByRole('button')
    expect(actions.map((button) => button.textContent)).toEqual(['Jogar contra o computador'])
    await app.user.click(actions[0] as HTMLElement)
    expect(screen.getByRole('group', { name: 'Sua cor' })).toBeInTheDocument()
  })

  it('MAS-08 com "Mostrar o Pip" desligado, a frase e o botão continuam na tela vazia', async () => {
    scriptEngines({})
    localStorage.setItem('pawnly-pip', '0')
    await renderApp('/app/jogar')
    expect(await screen.findByText('Nenhuma partida por aqui ainda, vamos jogar a primeira?')).toBeInTheDocument()
    expect(document.querySelectorAll('svg.pip')).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Jogar contra o computador' })).toBeInTheDocument()
  })
})

describe('começar a partida', () => {
  it('PLY-01 antes de começar, pergunta a cor (Brancas, Pretas, Aleatório) e o nível de 1 a 8', async () => {
    const transports = scriptEngines({})
    const app = await renderApp('/app/jogar')
    await app.user.click(await screen.findByRole('button', { name: 'Jogar contra o computador' }))

    const colors = within(screen.getByRole('group', { name: 'Sua cor' })).getAllByRole('button')
    expect(colors.map((button) => button.textContent)).toEqual(['Brancas', 'Pretas', 'Aleatório'])

    const levels = within(screen.getByRole('group', { name: 'Rating do computador' })).getAllByRole('button')
    expect(levels.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Rating ~800',
      'Rating ~1100',
      'Rating ~1350',
      'Rating ~1500',
      'Rating ~1700',
      'Rating ~2000',
      'Rating ~2500',
      'Rating 3000+',
    ])
    expect(levels.map((button) => button.textContent)).toEqual([
      '~800',
      '~1100',
      '~1350',
      '~1500',
      '~1700',
      '~2000',
      '~2500',
      '3000+',
    ])

    // a escolha fica marcada e a partida ainda não começou
    await app.user.click(screen.getByRole('button', { name: 'Pretas' }))
    await app.user.click(screen.getByRole('button', { name: 'Rating ~2000' }))
    expect(screen.getByRole('button', { name: 'Pretas' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Brancas' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Rating ~2000' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('setup-level')).toHaveTextContent('Computador ~2000')
    expect(screen.queryByRole('grid')).toBeNull()
    expect(heard(transports)).toEqual([])
  })

  it('PLY-01 de pretas no nível 4, a CPU abre a partida com o motor naquele nível', async () => {
    const transports = scriptEngines({ moves: ['e2e4'] })
    await startGame({ color: 'Pretas', level: 4 })

    await waitFor(() => expect(pieceOn('e4')).toBe('wp'))
    // o motor foi pedido na posição inicial, com Skill Level, profundidade e tempo do nível 4
    expect(heard(transports)).toEqual([
      'setoption name UCI_LimitStrength value true',
      'setoption name UCI_Elo value 1500',
      `position fen ${START_FEN}`,
      'go movetime 600',
    ])
    expect(screen.getByTestId('game-subtitle')).toHaveTextContent('Computador ~1500')
    expect(document.querySelector('.bwrap')).toHaveAttribute('data-orientation', 'black')
    expect(screen.getByTestId('game-turn')).toHaveTextContent('Sua vez')
    expect(await savedMoves()).toEqual(['e2e4'])
  })

  it('PLY-01 de brancas, a pessoa joga primeiro e a CPU responde no nível escolhido', async () => {
    const transports = scriptEngines({ moves: ['e7e5'] })
    const app = await startGame({ color: 'Brancas', level: 2 })

    expect(document.querySelector('.bwrap')).toHaveAttribute('data-orientation', 'white')
    expect(screen.getByTestId('game-turn')).toHaveTextContent('Sua vez')
    expect(notice()).toBe('Computador com rating ~1100. Boa sorte!')
    expect(heard(transports)).toEqual([])

    await playMove(app.user, 'e2', 'e4')
    await waitFor(() => expect(pieceOn('e5')).toBe('bp'))
    expect(heard(transports)).toEqual([
      'setoption name UCI_LimitStrength value false',
      'setoption name Skill Level value 2',
      `position fen ${AFTER_E4}`,
      'go depth 2 movetime 300',
    ])
    expect(notice()).toBe('O computador jogou e5. Sua vez.')
  })

  it.each([
    { drawn: 0, color: 'white', side: 'brancas' },
    { drawn: 0xffffffff, color: 'black', side: 'pretas' },
  ])('PLY-01 "Aleatório" sorteia a cor: com o sorteio em $drawn, a pessoa joga de $side', async ({ drawn, color }) => {
    scriptEngines({ moves: ['d2d4'] })
    vi.stubGlobal('crypto', {
      getRandomValues: (buffer: Uint32Array) => {
        buffer[0] = drawn
        return buffer
      },
    })
    await startGame({ color: 'Aleatório', level: 1 })

    expect(document.querySelector('.bwrap')).toHaveAttribute('data-orientation', color)
    // de pretas, a CPU abre; de brancas, ela espera o lance da pessoa
    if (color === 'black') await waitFor(() => expect(pieceOn('d4')).toBe('wp'))
    else expect(pieceOn('d4')).toBeNull()
    expect((await store.gameDoc.load())?.humanColor).toBe(color)
  })

  it('PLY-01 trocar o nível durante a partida vale para o próximo lance da CPU', async () => {
    const transports = scriptEngines({ moves: ['e7e5', 'b8c6'] })
    const app = await startGame({ level: 1 })
    await playLine(app.user, ['e2e4', 'e7e5'])

    await app.user.click(screen.getByRole('button', { name: 'Rating ~1700' }))
    expect(screen.getByTestId('game-subtitle')).toHaveTextContent('Computador ~1700')
    expect(notice()).toBe('Computador com rating ~1700. Boa sorte!')

    await playLine(app.user, ['g1f3', 'b8c6'])
    expect(heard(transports).filter((line) => line.startsWith('go ') || line.startsWith('setoption'))).toEqual([
      'setoption name UCI_LimitStrength value false',
      'setoption name Skill Level value 0',
      'go depth 1 movetime 200',
      'setoption name UCI_LimitStrength value true',
      'setoption name UCI_Elo value 1700',
      'go movetime 800',
    ])
    await waitFor(async () => expect((await store.gameDoc.load())?.level).toBe(5))
  })
})

describe('lance ilegal', () => {
  it('PLY-02 o lance ilegal no tabuleiro é recusado: a peça fica na casa e a posição não muda', async () => {
    const transports = scriptEngines({ moves: ['e7e5'] })
    const app = await startGame()

    // peão de e2 direto para e5: não é lance
    await playMove(app.user, 'e2', 'e5')
    expect(pieceOn('e2')).toBe('wp')
    expect(pieceOn('e5')).toBeNull()
    expect(notice()).toBe('Esse lance não é permitido. A peça voltou e a posição continua a mesma.')
    expect(screen.getByTestId('game-turn')).toHaveTextContent('Sua vez')
    expect(screen.getByTestId('game-moves')).toHaveAttribute('data-plies', '0')
    // nada foi para o motor nem para a partida salva
    expect(heard(transports)).toEqual([])
    expect(await savedMoves()).toEqual([])

    // sem penalidade: o lance legal segue valendo
    await playMove(app.user, 'e2', 'e4')
    await waitFor(() => expect(pieceOn('e5')).toBe('bp'))
    expect(movesText()).toBe('1. e4 e5')
  })

  it('PLY-02 o lance ilegal digitado é recusado do mesmo jeito, e o legal digitado é jogado', async () => {
    scriptEngines({ moves: ['g8f6'] })
    const app = await startGame()

    // o rei não pode ir a e2: o peão dele está lá
    await typeMove(app.user, 'Re2')
    expect(pieceOn('e1')).toBe('wk')
    expect(pieceOn('e2')).toBe('wp')
    expect(notice()).toBe('Esse lance não é permitido. A peça voltou e a posição continua a mesma.')
    expect(await savedMoves()).toEqual([])

    await typeMove(app.user, 'zzz')
    expect(notice()).toBe('Não entendi esse lance. Tente algo como Cf3 ou g1f3.')
    expect(screen.getByTestId('game-moves')).toHaveAttribute('data-plies', '0')

    await typeMove(app.user, 'Cf3')
    await waitFor(() => expect(pieceOn('f6')).toBe('bn'))
    expect(pieceOn('f3')).toBe('wn')
    expect(movesText()).toBe('1. Cf3 Cf6')
  })

  it('PLY-02 na vez da CPU o tabuleiro não aceita lance da pessoa', async () => {
    scriptEngines({ moves: ['e7e5'], delayMs: 60_000 })
    const app = await startGame()
    const user = freezeTimers()
    await playMove(user, 'e2', 'e4')
    expect(screen.getByTestId('game-turn')).toHaveTextContent('Computador pensando')

    await playMove(user, 'd2', 'd4')
    await playMove(user, 'e7', 'e5')
    expect(pieceOn('d2')).toBe('wp')
    expect(pieceOn('e7')).toBe('bp')
    expect(movesText()).toBe('1. e4')
    app.unmount()
  })

  it('N1 um lance ilegal devolvido pelo motor não entra no tabuleiro nem na partida salva', async () => {
    // o motor "responde" um peão de e7 em e4, casa do peão branco
    scriptEngines({ moves: ['e7e4'] })
    const app = await startGame()
    await playMove(app.user, 'e2', 'e4')

    expect(await screen.findByText('O computador não respondeu')).toBeInTheDocument()
    expect(pieceOn('e7')).toBe('bp')
    expect(pieceOn('e4')).toBe('wp')
    expect(movesText()).toBe('1. e4')
    expect(await savedMoves()).toEqual(['e2e4'])
  })

  it('N1 partida salva com lance ilegal não é mostrada: a tela abre como sem partida salva', async () => {
    scriptEngines({})
    await renderApp('/app/jogar', {
      seed: (seedStore) => seedStore.gameDoc.save(savedGame(['e2e4', 'e7e5', 'e4e5'])),
    })
    expect(await screen.findByText('Nenhuma partida salva')).toBeInTheDocument()
    expect(screen.queryByRole('grid')).toBeNull()
  })
})

describe('resposta da CPU', () => {
  it.each([
    { level: 6, limit: 3000 },
    { level: 8, limit: 8000 },
  ])(
    'PLY-03 no nível $level, mesmo com um motor que demoraria 1 minuto, a resposta aparece em até $limit ms',
    async ({ level, limit }) => {
      scriptEngines({ moves: ['e7e5'], delayMs: 60_000 })
      const app = await startGame({ level })
      const user = freezeTimers()
      await playMove(user, 'e2', 'e4')
      expect(pieceOn('e5')).toBeNull()

      await advance(limit)
      expect(pieceOn('e5')).toBe('bp')
      expect(screen.getByTestId('game-turn')).toHaveTextContent('Sua vez')
      app.unmount()
    },
  )

  it('PLY-03 a resposta aparece quando o motor responde, nunca antes de 600 ms, e a vez volta para a pessoa', async () => {
    scriptEngines({ moves: ['e7e5'], delayMs: 150 })
    const app = await startGame({ level: 1 })
    const user = freezeTimers()
    await playMove(user, 'e2', 'e4')
    expect(screen.getByTestId('game-turn')).toHaveTextContent('Computador pensando')
    expect(notice()).toBe('O computador está pensando…')

    // o motor respondeu aos 150 ms; o lance só sai depois do tempo mínimo de "pensar"
    await advance(CPU_MIN_THINK_MS - 1)
    expect(pieceOn('e5')).toBeNull()
    await advance(1)
    expect(pieceOn('e5')).toBe('bp')
    expect(screen.getByTestId('game-turn')).toHaveTextContent('Sua vez')
    app.unmount()
  })
})

describe('fim de partida', () => {
  it('PLY-04 xeque-mate da pessoa encerra a partida com "Vitória" e o motivo "Xeque-mate"', async () => {
    scriptEngines({ moves: cpuMoves(SCHOLAR_MATE) })
    const app = await startGame()
    await playLine(app.user, SCHOLAR_MATE)

    expect(await screen.findByTestId('game-result')).toHaveTextContent('Vitória')
    expect(screen.getByTestId('game-reason')).toHaveTextContent('Xeque-mate')
    // a partida acabou: o tabuleiro mostra a posição final e não aceita mais lance
    expect(pieceOn('f7')).toBe('wq')
    await playMove(app.user, 'e8', 'f7')
    expect(pieceOn('e8')).toBe('bk')
    expect(screen.queryByRole('button', { name: 'Desistir' })).toBeNull()
    expect((await store.gameDoc.load())?.status).toBe('finished')
  })

  it('PLY-04 xeque-mate da CPU encerra a partida com "Derrota" e o motivo "Xeque-mate"', async () => {
    scriptEngines({ moves: cpuMoves(FOOL_MATE) })
    const app = await startGame()
    await playLine(app.user, FOOL_MATE)

    expect(await screen.findByTestId('game-result')).toHaveTextContent('Derrota')
    expect(screen.getByTestId('game-reason')).toHaveTextContent('Xeque-mate')
    expect(pieceOn('h4')).toBe('bq')
  })

  it('PLY-04 afogamento encerra em "Empate" com o motivo "Afogamento"', async () => {
    scriptEngines({})
    const app = await openSaved(savedGame(STALEMATE.slice(0, -1)))
    await playMove(app.user, 'c8', 'e6')

    expect(await screen.findByTestId('game-result')).toHaveTextContent('Empate')
    expect(screen.getByTestId('game-reason')).toHaveTextContent('Afogamento')
  })

  it('PLY-04 a terceira repetição da posição encerra em "Empate" com o motivo "Tripla repetição"', async () => {
    scriptEngines({ moves: cpuMoves(THREEFOLD) })
    const app = await startGame()
    await playLine(app.user, THREEFOLD)

    expect(await screen.findByTestId('game-result')).toHaveTextContent('Empate')
    expect(screen.getByTestId('game-reason')).toHaveTextContent('Tripla repetição')
  })

  it('PLY-04 cem meios-lances sem captura nem peão encerram em "Empate" com o motivo "Regra dos 50 lances"', async () => {
    scriptEngines({})
    const app = await openSaved(savedGame(FIFTY_MOVES.slice(0, -1), { humanColor: 'black' }))
    expect(screen.queryByTestId('game-result')).toBeNull()
    await playMove(app.user, 'g8', 'h8')

    expect(await screen.findByTestId('game-result')).toHaveTextContent('Empate')
    expect(screen.getByTestId('game-reason')).toHaveTextContent('Regra dos 50 lances')
  })

  it('PLY-04 rei e cavalo contra rei encerram em "Empate" com o motivo "Material insuficiente"', async () => {
    scriptEngines({})
    const app = await openSaved(savedGame(INSUFFICIENT_MATERIAL.slice(0, -1)))
    await playMove(app.user, 'd3', 'c2')

    expect(await screen.findByTestId('game-result')).toHaveTextContent('Empate')
    expect(screen.getByTestId('game-reason')).toHaveTextContent('Material insuficiente')
  })

  it('PLY-10 ao terminar, a partida conta a atividade do dia e lista os lances em notação algébrica', async () => {
    scriptEngines({ moves: cpuMoves(SCHOLAR_MATE) })
    const app = await startGame({ level: 1 })
    expect(store.getSnapshot().streak).toMatchObject({ current: 0, activeToday: false })
    await playLine(app.user, SCHOLAR_MATE)

    expect(await screen.findByTestId('game-streak')).toHaveTextContent('1 dia seguido')
    expect(store.getSnapshot().streak).toMatchObject({ current: 1, activeToday: true })
    expect(store.getSnapshot().games).toEqual({ played: 1, wins: 1, draws: 0, losses: 0 })
    // cavalo é C, dama é D: as letras das peças em português
    expect(movesText()).toBe('1. e4 e5 2. Bc4 Cc6 3. Dh5 Cf6 4. Dxf7#')

    const events = await store.listPending()
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({
      kind: 'game.finished',
      payload: { level: 1, color: 'white', result: 'win', reason: 'checkmate', plies: 7 },
    })
  })

  it('PLY-10 depois do fim, "Jogar de novo" volta à escolha de cor e nível, já no nível da partida anterior', async () => {
    scriptEngines({ moves: cpuMoves(FOOL_MATE) })
    const app = await startGame({ level: 3 })
    await playLine(app.user, FOOL_MATE)
    await app.user.click(await screen.findByRole('button', { name: 'Jogar de novo' }))

    expect(screen.getByRole('group', { name: 'Sua cor' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Rating ~1350' })).toHaveAttribute('aria-pressed', 'true')
    await app.user.click(screen.getByRole('button', { name: 'Começar a partida' }))
    await screen.findByRole('grid')
    expect(screen.getByTestId('game-moves')).toHaveAttribute('data-plies', '0')
    expect(pieceOn('e2')).toBe('wp')
  })
})

describe('desistir', () => {
  it('PLY-05 "Desistir" pede confirmação: "Não" mantém a partida e "Sim" encerra como derrota', async () => {
    scriptEngines({ moves: ['e7e5', 'b8c6'] })
    const app = await startGame()
    await playLine(app.user, ['e2e4', 'e7e5'])

    await app.user.click(screen.getByRole('button', { name: 'Desistir' }))
    expect(screen.getByText('Desistir desta partida?')).toBeInTheDocument()
    // só perguntar não encerra nada
    expect(screen.queryByTestId('game-result')).toBeNull()
    expect((await store.gameDoc.load())?.status).toBe('in_progress')

    await app.user.click(screen.getByRole('button', { name: 'Não' }))
    expect(screen.queryByText('Desistir desta partida?')).toBeNull()
    expect(screen.queryByTestId('game-result')).toBeNull()
    await playLine(app.user, ['g1f3', 'b8c6'])
    expect(movesText()).toBe('1. e4 e5 2. Cf3 Cc6')

    await app.user.click(screen.getByRole('button', { name: 'Desistir' }))
    await app.user.click(screen.getByRole('button', { name: 'Sim' }))
    expect(await screen.findByTestId('game-result')).toHaveTextContent('Derrota')
    expect(screen.getByTestId('game-reason')).toHaveTextContent('Desistência')
    expect(store.getSnapshot().games).toEqual({ played: 1, wins: 0, draws: 0, losses: 1 })
    expect(await store.gameDoc.load()).toMatchObject({ status: 'finished', moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6'] })
  })
})

describe('voltar lance', () => {
  it('PLY-06 com "Permitir voltar lance" ligado, "Voltar" desfaz o último par de lances', async () => {
    scriptEngines({ moves: ['e7e5', 'b8c6'] })
    const app = await startGame()
    // antes do primeiro lance não há o que voltar
    expect(screen.getByRole('button', { name: 'Voltar' })).toBeDisabled()
    await playLine(app.user, ['e2e4', 'e7e5', 'g1f3', 'b8c6'])

    await app.user.click(screen.getByRole('button', { name: 'Voltar' }))
    expect(pieceOn('g1')).toBe('wn')
    expect(pieceOn('f3')).toBeNull()
    expect(pieceOn('b8')).toBe('bn')
    expect(pieceOn('c6')).toBeNull()
    expect(movesText()).toBe('1. e4 e5')
    expect(notice()).toBe('Lance desfeito. Sua vez.')
    expect(screen.getByTestId('game-turn')).toHaveTextContent('Sua vez')
    await waitFor(async () => expect(await savedMoves()).toEqual(['e2e4', 'e7e5']))

    // de novo, até a posição inicial
    await app.user.click(screen.getByRole('button', { name: 'Voltar' }))
    expect(pieceOn('e2')).toBe('wp')
    expect(pieceOn('e7')).toBe('bp')
    expect(pieceOn('e4')).toBeNull()
    expect(screen.getByTestId('game-moves')).toHaveAttribute('data-plies', '0')
    expect(screen.getByRole('button', { name: 'Voltar' })).toBeDisabled()
  })

  it('PLY-06 voltar enquanto a CPU pensa desfaz o lance da pessoa e cancela a resposta', async () => {
    const transports = scriptEngines({ moves: ['e7e5'], delayMs: 2000 })
    const app = await startGame({ level: 8 })
    const user = freezeTimers()
    await playMove(user, 'e2', 'e4')
    await advance(500)
    expect(screen.getByTestId('game-turn')).toHaveTextContent('Computador pensando')

    await user.click(screen.getByRole('button', { name: 'Voltar' }))
    expect(pieceOn('e2')).toBe('wp')
    expect(pieceOn('e4')).toBeNull()
    expect(screen.getByTestId('game-turn')).toHaveTextContent('Sua vez')
    expect(heard(transports)).toContain('stop')

    // a resposta cancelada nunca chega ao tabuleiro
    await advance(10_000)
    expect(pieceOn('e7')).toBe('bp')
    expect(pieceOn('e5')).toBeNull()
    expect(screen.getByTestId('game-moves')).toHaveAttribute('data-plies', '0')

    // e a partida segue: outro lance, outra resposta
    await playMove(user, 'd2', 'd4')
    await advance(2000)
    expect(pieceOn('d4')).toBe('wp')
    expect(pieceOn('e5')).toBe('bp')
    app.unmount()
  })

  it('PLY-06 com "Permitir voltar lance" desligado nos ajustes, a partida não oferece voltar', async () => {
    scriptEngines({ moves: ['e7e5'] })
    const app = await renderApp('/app/ajustes')
    const setting = await screen.findByRole('switch', { name: /Permitir voltar lance/ })
    expect(setting).toHaveAttribute('aria-checked', 'true')
    await app.user.click(setting)
    expect(setting).toHaveAttribute('aria-checked', 'false')

    await act(async () => {
      await app.router.navigate('/app/jogar')
    })
    await app.user.click(await screen.findByRole('button', { name: 'Jogar contra o computador' }))
    await app.user.click(screen.getByRole('button', { name: 'Começar a partida' }))
    await screen.findByRole('grid')
    await playLine(app.user, ['e2e4', 'e7e5'])
    expect(screen.queryByRole('button', { name: 'Voltar' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Dica' })).toBeInTheDocument()

    // ligando o ajuste de novo, a mesma partida passa a deixar voltar
    await act(async () => {
      await app.router.navigate('/app/ajustes')
    })
    await app.user.click(await screen.findByRole('switch', { name: /Permitir voltar lance/ }))
    await act(async () => {
      await app.router.navigate('/app/jogar')
    })
    await screen.findByRole('grid')
    await app.user.click(await screen.findByRole('button', { name: 'Voltar' }))
    expect(pieceOn('e2')).toBe('wp')
    expect(pieceOn('e7')).toBe('bp')
  })
})

describe('dica', () => {
  it('PLY-07 a dica destaca a casa de origem e a de destino do melhor lance do motor', async () => {
    const transports = scriptEngines({ moves: ['e7e5'], hints: ['g1f3', 'f1c4'] })
    const app = await startGame({ level: 1 })
    expect(document.querySelectorAll('[data-hl]')).toHaveLength(0)

    await app.user.click(screen.getByRole('button', { name: 'Dica' }))
    await waitFor(() => expect(document.querySelector('[data-hl="g1"]')).not.toBeNull())
    expect(document.querySelector('[data-hl="f3"]')).not.toBeNull()
    expect(document.querySelectorAll('[data-hl]')).toHaveLength(2)
    expect(document.querySelectorAll('svg.board .arw').length).toBeGreaterThan(0)
    expect(notice()).toBe('Dica: Cavalo de g1 para f3.')
    // o motor foi pedido em força máxima, na posição da partida; a dica não joga o lance
    expect(heard(transports)).toEqual([
      'setoption name UCI_LimitStrength value false',
      'setoption name Skill Level value 20',
      `position fen ${START_FEN}`,
      'go depth 12 movetime 1000',
    ])
    expect(pieceOn('g1')).toBe('wn')
    expect(screen.getByTestId('game-moves')).toHaveAttribute('data-plies', '0')

    // a dica some com o lance seguinte, e a próxima vale para a nova posição
    await playLine(app.user, ['e2e4', 'e7e5'])
    expect(document.querySelector('[data-hl="g1"]')).toBeNull()
    expect(document.querySelectorAll('svg.board .arw')).toHaveLength(0)
    await app.user.click(screen.getByRole('button', { name: 'Dica' }))
    await waitFor(() => expect(document.querySelector('[data-hl="f1"]')).not.toBeNull())
    expect(document.querySelector('[data-hl="c4"]')).not.toBeNull()
    expect(document.querySelectorAll('[data-hl]')).toHaveLength(2)
  })

  it('N1 uma dica com lance ilegal não é mostrada', async () => {
    scriptEngines({ hints: ['e2e5'] })
    const app = await startGame()
    await app.user.click(screen.getByRole('button', { name: 'Dica' }))

    expect(await screen.findByText('O computador não respondeu')).toBeInTheDocument()
    expect(document.querySelectorAll('[data-hl]')).toHaveLength(0)
    expect(document.querySelectorAll('svg.board .arw')).toHaveLength(0)
  })
})

describe('partida salva', () => {
  it('PLY-08 cada lance é salvo, e reabrir a tela retoma a mesma posição', async () => {
    scriptEngines({ moves: ['e7e5', 'b8c6'], delayMs: 5000 })
    const first = await startGame({ level: 2 })
    const user = freezeTimers()

    // o lance da pessoa já está salvo antes de a CPU responder
    await playMove(user, 'e2', 'e4')
    await waitFor(async () => expect(await savedMoves()).toEqual(['e2e4']))
    expect(pieceOn('e5')).toBeNull()
    await advance(5000)
    await waitFor(async () => expect(await savedMoves()).toEqual(['e2e4', 'e7e5']))
    await playMove(user, 'g1', 'f3')
    await advance(5000)
    await waitFor(async () => expect(await savedMoves()).toEqual(['e2e4', 'e7e5', 'g1f3', 'b8c6']))
    vi.useRealTimers()
    vi.unstubAllGlobals()
    first.unmount()

    // fechou e abriu de novo: mesma posição, mesmos lances, mesmo nível, vez da pessoa
    scriptEngines({ moves: ['e7e5', 'b8c6', 'g8f6'] })
    const again = await renderApp('/app/jogar')
    await screen.findByRole('grid')
    expect(pieceOn('e4')).toBe('wp')
    expect(pieceOn('e5')).toBe('bp')
    expect(pieceOn('f3')).toBe('wn')
    expect(pieceOn('c6')).toBe('bn')
    expect(pieceOn('g1')).toBeNull()
    expect(movesText()).toBe('1. e4 e5 2. Cf3 Cc6')
    expect(screen.getByTestId('game-subtitle')).toHaveTextContent('Computador ~1100')
    expect(screen.getByTestId('game-turn')).toHaveTextContent('Sua vez')

    // e a partida continua de onde parou
    await playLine(again.user, ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6'].slice(4))
    expect(movesText()).toBe('1. e4 e5 2. Cf3 Cc6 3. Bc4 Cf6')
  })

  it('PLY-08 partida fechada na vez da CPU é retomada com a CPU respondendo', async () => {
    const transports = scriptEngines({ moves: ['c7c5'] })
    await openSaved(savedGame(['e2e4'], { level: 3 }))

    await waitFor(() => expect(pieceOn('c5')).toBe('bp'))
    expect(heard(transports)).toEqual([
      'setoption name UCI_LimitStrength value true',
      'setoption name UCI_Elo value 1350',
      `position fen ${AFTER_E4}`,
      'go movetime 500',
    ])
    expect(movesText()).toBe('1. e4 c5')
  })

  it('PLY-08 a tela inicial oferece a partida em andamento e leva de volta a ela', async () => {
    scriptEngines({})
    const app = await renderApp('/app', {
      seed: (seedStore) => seedStore.gameDoc.save(savedGame(['e2e4', 'e7e5'], { level: 2 })),
    })
    const card = await screen.findByRole('link', {
      name: /Jogar contra o computador.*Partida em andamento · rating ~1100/,
    })
    await app.user.click(card)
    expect(app.path()).toBe('/app/jogar')
    await screen.findByRole('grid')
    expect(movesText()).toBe('1. e4 e5')
  })

  it('PLY-08 partida encerrada não é retomada: a tela abre na escolha de uma nova', async () => {
    scriptEngines({})
    await renderApp('/app/jogar', {
      seed: (seedStore) => seedStore.gameDoc.save(savedGame(['e2e4', 'e7e5'], { status: 'finished', level: 4 })),
    })
    expect(await screen.findByRole('group', { name: 'Sua cor' })).toBeInTheDocument()
    expect(screen.queryByRole('grid')).toBeNull()
    expect(screen.getByRole('button', { name: 'Rating ~1500' })).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('falha do motor', () => {
  it('PLY-09 motor sem responder por 15 s: mostra "O computador não respondeu" com "Tentar de novo" e mantém a posição', async () => {
    scriptEngines({ failure: 'silent' }, { moves: ['e7e5'] })
    const app = await startGame({ level: 1 })
    const user = freezeTimers()
    await playMove(user, 'e2', 'e4')

    await advance(14_999)
    expect(screen.queryByText('O computador não respondeu')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull()

    await advance(1)
    expect(screen.getByText('O computador não respondeu')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
    // a posição fica como estava: o lance da pessoa no tabuleiro, na lista e salvo
    expect(pieceOn('e4')).toBe('wp')
    expect(pieceOn('e7')).toBe('bp')
    expect(movesText()).toBe('1. e4')
    await waitFor(async () => expect(await savedMoves()).toEqual(['e2e4']))

    // "Tentar de novo" pede o lance da mesma posição a um motor novo
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    await advance(CPU_MIN_THINK_MS)
    expect(pieceOn('e5')).toBe('bp')
    expect(screen.queryByText('O computador não respondeu')).toBeNull()
    expect(movesText()).toBe('1. e4 e5')
    app.unmount()
  })

  it('PLY-09 motor que não carrega: mesma mensagem, mesma posição, e "Tentar de novo" resolve', async () => {
    const transports = scriptEngines({ failure: 'load' }, { moves: ['e7e5'] })
    const app = await startGame({ level: 5 })
    await playMove(app.user, 'e2', 'e4')

    expect(await screen.findByText('O computador não respondeu')).toBeInTheDocument()
    expect(pieceOn('e4')).toBe('wp')
    expect(movesText()).toBe('1. e4')

    await app.user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    await waitFor(() => expect(pieceOn('e5')).toBe('bp'))
    expect(screen.queryByText('O computador não respondeu')).toBeNull()
    // o motor novo recebeu a mesma posição, no mesmo nível
    expect(transports).toHaveLength(2)
    expect(heard(transports.slice(1))).toEqual([
      'setoption name UCI_LimitStrength value true',
      'setoption name UCI_Elo value 1700',
      `position fen ${AFTER_E4}`,
      'go movetime 800',
    ])
  })

  it('PLY-09 motor que quebra no meio da busca: a pessoa pode tentar de novo ou voltar o lance', async () => {
    scriptEngines({ failure: 'crash' }, { moves: ['e7e5'] })
    const app = await startGame()
    await playMove(app.user, 'e2', 'e4')
    expect(await screen.findByText('O computador não respondeu')).toBeInTheDocument()

    await app.user.click(screen.getByRole('button', { name: 'Voltar' }))
    expect(screen.queryByText('O computador não respondeu')).toBeNull()
    expect(pieceOn('e2')).toBe('wp')
    await playLine(app.user, ['d2d4', 'e7e5'])
    expect(movesText()).toBe('1. d4 e5')
  })

  it('PLY-09 dica sem resposta por 15 s mostra a mesma mensagem, e "Tentar de novo" traz a dica', async () => {
    scriptEngines({ failure: 'silent' }, { hints: ['e2e4'] })
    const app = await startGame()
    const user = freezeTimers()
    await user.click(screen.getByRole('button', { name: 'Dica' }))
    await advance(14_999)
    expect(screen.queryByText('O computador não respondeu')).toBeNull()
    await advance(1)
    expect(screen.getByText('O computador não respondeu')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    await advance(0)
    expect(document.querySelector('[data-hl="e2"]')).not.toBeNull()
    expect(document.querySelector('[data-hl="e4"]')).not.toBeNull()
    expect(screen.queryByText('O computador não respondeu')).toBeNull()
    app.unmount()
  })

  it('PLY-09 dica que falhou não trava a partida: o lance seguinte é respondido por um motor novo', async () => {
    const transports = scriptEngines({ failure: 'crash' }, { moves: ['e7e5'] })
    const app = await startGame()
    await app.user.click(screen.getByRole('button', { name: 'Dica' }))
    expect(await screen.findByText('O computador não respondeu')).toBeInTheDocument()

    await playMove(app.user, 'e2', 'e4')
    await waitFor(() => expect(pieceOn('e5')).toBe('bp'))
    expect(screen.queryByText('O computador não respondeu')).toBeNull()
    expect(transports).toHaveLength(2)
  })
})
