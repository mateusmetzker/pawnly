import { describe, expect, it } from 'vitest'
import { moveListPtBr } from '../chess/notation'
import { type Position, positionFromFen, replay, START_FEN, startPosition, turnOf } from '../chess/position'
import { EventPayloadSchemas } from '../contract/events'
import { type GameDoc, GameDocSchema } from '../contract/game'
import texts from '../i18n/pt-BR.json' with { type: 'json' }
import { seededRng } from '../random'
import {
  canTakeback,
  finishedPayload,
  type Game,
  humanToMove,
  newGame,
  openGame,
  playMove,
  resign,
  resultFor,
  setAllowTakeback,
  setLevel,
  takeback,
} from './game'
import {
  ENGINE_STOP_GRACE_MS,
  engineOptions,
  goCommand,
  HINT_OPTIONS,
  HINT_SEARCH,
  hintGoCommand,
  LEVELS,
  levelInfo,
} from './levels'
import { outcome } from './outcome'

const NOW = new Date('2026-12-20T12:00:00.000Z')
const LATER = new Date('2026-12-20T12:00:05.000Z')

function open(fen: string): Position {
  const result = positionFromFen(fen)
  if (!result.ok) throw new Error(`FEN inválido no teste: ${fen}`)
  return result.pos
}

function start(color: 'white' | 'black' = 'white', allowTakeback = true): Game {
  return newGame({ level: 1, color, allowTakeback, now: NOW }, seededRng(7))
}

/** Joga os lances em ordem; qualquer recusa quebra o teste. */
function play(game: Game, ucis: string[], now: Date = LATER): Game {
  let current = game
  for (const uci of ucis) {
    const played = playMove(current, uci, now)
    if (!played.ok) throw new Error(`lance recusado no teste: ${uci} (${played.reason})`)
    current = played.game
  }
  return current
}

/** Mate do pastor: as brancas dão mate no quarto lance. */
const SCHOLAR = ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7']
/** Mate do louco: as pretas dão mate no segundo lance. */
const FOOL = ['f2f3', 'e7e5', 'g2g4', 'd8h4']
/** Afogamento em 10 lances (Sam Loyd): depois de 10. De6 as pretas não têm lance e não estão em xeque. */
const STALEMATE = [
  'e2e3',
  'a7a5',
  'd1h5',
  'a8a6',
  'h5a5',
  'h7h5',
  'h2h4',
  'a6h6',
  'a5c7',
  'f7f6',
  'c7d7',
  'e8f7',
  'd7b7',
  'd8d3',
  'b7b8',
  'd3h7',
  'b8c8',
  'f7g6',
  'c8e6',
]
/** Os cavalos saem e voltam: a posição inicial se repete. */
const KNIGHTS_OUT_AND_BACK = ['g1f3', 'g8f6', 'f3g1', 'f6g8']

describe('níveis da CPU', () => {
  it('PLY-01 são 8 níveis, de 1 a 8, com nomes em português do Aprendiz ao Mestre', () => {
    expect(LEVELS.map((item) => item.level)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(LEVELS.map((item) => item.name)).toEqual([
      'Aprendiz',
      'Curioso',
      'Praticante',
      'Intermediário',
      'Competidor',
      'Forte',
      'Expert',
      'Mestre',
    ])
    // os mesmos nomes que a tela mostra para o nível da pessoa (DA-02)
    expect(LEVELS.map((item) => item.name)).toEqual(Object.values(texts.level))
  })

  it('PLY-01 cada nível tem rating, força e tempo válidos, sempre mais fortes que o anterior', () => {
    expect(levelInfo(1)).toMatchObject({ skill: 0, depth: 1, movetime: 200, elo: null })
    expect(levelInfo(8)).toMatchObject({ skill: 20, depth: 16, movetime: 4000, elo: null })
    for (const [index, item] of LEVELS.entries()) {
      expect(item.skill).toBeGreaterThanOrEqual(0)
      expect(item.skill).toBeLessThanOrEqual(20)
      const weaker = LEVELS[index - 1]
      if (weaker) {
        expect(item.rating).toBeGreaterThan(weaker.rating)
        expect(item.movetime).toBeGreaterThan(weaker.movetime)
      }
    }
    expect(() => levelInfo(0)).toThrow()
    expect(() => levelInfo(9)).toThrow()
    expect(() => goCommand(2.5)).toThrow()
  })

  it('RAT-01 a tabela nível -> rating: estimativa abaixo de 1320, UCI_Elo do 3 ao 7, força máxima no 8', () => {
    expect(LEVELS.map((item) => item.label)).toEqual([
      '~800',
      '~1100',
      '~1350',
      '~1500',
      '~1700',
      '~2000',
      '~2500',
      '3000+',
    ])
    for (const item of LEVELS) {
      if (item.elo === null) continue
      expect(item.elo).toBe(item.rating)
      expect(item.elo).toBeGreaterThanOrEqual(1320)
      expect(item.elo).toBeLessThanOrEqual(3190)
    }
    expect(LEVELS.filter((item) => item.elo !== null).map((item) => item.level)).toEqual([3, 4, 5, 6, 7])
    expect(goCommand(3)).toBe('go movetime 500')
    expect(goCommand(1)).toBe('go depth 1 movetime 200')
    expect(engineOptions(1)).toEqual([
      'setoption name UCI_LimitStrength value false',
      'setoption name Skill Level value 0',
    ])
    expect(engineOptions(4)).toEqual([
      'setoption name UCI_LimitStrength value true',
      'setoption name UCI_Elo value 1500',
    ])
    expect(HINT_OPTIONS).toEqual(engineOptions(8))
  })

  it('PLY-03 o tempo de busca de cada nível, mais a folga do stop, fica abaixo do limite: 3 s até o nível 6 e 8 s no 7 e no 8', () => {
    for (const item of LEVELS) {
      const limit = item.level <= 6 ? 3000 : 8000
      expect(item.movetime + ENGINE_STOP_GRACE_MS, `nível ${item.level}`).toBeLessThan(limit)
    }
  })

  it('PLY-07 a dica busca em força máxima, até a profundidade 12 ou 1 segundo', () => {
    expect(HINT_SEARCH).toEqual({ skill: 20, depth: 12, movetime: 1000 })
    expect(hintGoCommand()).toBe('go depth 12 movetime 1000')
  })
})

describe('partida nova', () => {
  it('PLY-01 começa na posição inicial, em andamento, com o nível e a cor escolhidos', () => {
    for (const color of ['white', 'black'] as const) {
      for (const level of [1, 5, 8]) {
        const game = newGame({ level, color, allowTakeback: true, now: NOW }, seededRng(level))
        expect(game.pos.fen).toBe(START_FEN)
        expect(game.moves).toEqual([])
        expect(game.finish).toBeNull()
        expect(game.doc).toMatchObject({
          status: 'in_progress',
          level,
          humanColor: color,
          allowTakeback: true,
          moves: [],
          updatedAt: '2026-12-20T12:00:00.000Z',
        })
        expect(GameDocSchema.safeParse(game.doc).success).toBe(true)
      }
    }
    // as brancas começam: a vez é da pessoa só quando ela joga de brancas
    expect(humanToMove(start('white'))).toBe(true)
    expect(humanToMove(start('black'))).toBe(false)
  })

  it('PLY-01 "Aleatório" sorteia a cor: sai brancas ou pretas conforme o sorteio, e as duas aparecem', () => {
    const pick = (value: number) => {
      const values = [value]
      // o primeiro número decide a cor; os seguintes fazem o id da partida
      const rng = () => values.shift() ?? 0.5
      return newGame({ level: 3, color: 'random', allowTakeback: true, now: NOW }, rng).doc.humanColor
    }
    expect(pick(0)).toBe('white')
    expect(pick(0.49)).toBe('white')
    expect(pick(0.5)).toBe('black')
    expect(pick(0.99)).toBe('black')

    const drawn = new Set<string>()
    const rng = seededRng(2026)
    for (let index = 0; index < 40; index++) {
      drawn.add(newGame({ level: 3, color: 'random', allowTakeback: true, now: NOW }, rng).doc.humanColor)
    }
    expect([...drawn].sort()).toEqual(['black', 'white'])
  })

  it('PLY-01 cada partida tem o seu id, e nível fora de 1 a 8 não começa partida', () => {
    const rng = seededRng(11)
    const first = newGame({ level: 1, color: 'white', allowTakeback: true, now: NOW }, rng)
    const second = newGame({ level: 1, color: 'white', allowTakeback: true, now: NOW }, rng)
    expect(first.doc.gameId).not.toBe(second.doc.gameId)
    expect(() => newGame({ level: 0, color: 'white', allowTakeback: true, now: NOW }, rng)).toThrow()
    expect(() => newGame({ level: 9, color: 'white', allowTakeback: true, now: NOW }, rng)).toThrow()
  })
})

describe('lances da partida', () => {
  it('PLY-02 o lance legal entra na lista, muda a posição e a hora do documento', () => {
    const game = start()
    const played = playMove(game, 'e2e4', LATER)
    if (!played.ok) throw new Error('e2e4 devia ser aceito')
    expect(played.move).toMatchObject({ from: 'e2', to: 'e4', san: 'e4', piece: 'p', color: 'white' })
    expect(played.game.doc.moves).toEqual(['e2e4'])
    expect(played.game.doc.updatedAt).toBe('2026-12-20T12:00:05.000Z')
    expect(played.game.pos.fen).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')
    expect(humanToMove(played.game)).toBe(false)
    // a partida de antes não foi tocada
    expect(game.doc.moves).toEqual([])
    expect(game.pos.fen).toBe(START_FEN)
  })

  it('PLY-02 o lance ilegal é recusado e a partida fica exatamente como estava', () => {
    const game = play(start(), ['e2e4', 'e7e5'])
    const before: Game = JSON.parse(JSON.stringify(game))
    for (const uci of ['e4e6', 'e1e3', 'a1a5', 'e7e5', 'g1g3', 'e4e5', 'xx', 'e2e4q', '']) {
      expect(playMove(game, uci, LATER), uci).toEqual({ ok: false, reason: 'illegal' })
    }
    expect(game).toEqual(before)
    expect(game.pos.fen).toBe(before.pos.fen)
  })

  it('N1 nenhum lance, da pessoa ou do motor, muda a posição sem ser legal: a lista guardada sempre refaz a mesma posição', () => {
    const rng = seededRng(5)
    let game = start()
    const squares = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].flatMap((file) =>
      ['1', '2', '3', '4', '5', '6', '7', '8'].map((rank) => `${file}${rank}`),
    )
    let accepted = 0
    for (let attempt = 0; attempt < 4000 && game.finish === null; attempt++) {
      const uci = `${squares[Math.floor(rng() * 64)]}${squares[Math.floor(rng() * 64)]}`
      const before = game
      const played = playMove(game, uci, LATER)
      if (!played.ok) {
        expect(game).toBe(before)
        continue
      }
      accepted++
      game = played.game
      // o que foi aceito refaz, lance a lance, exatamente a posição da partida
      const again = replay(startPosition(), game.doc.moves)
      expect(again.ok && again.pos.fen).toBe(game.pos.fen)
      expect(openGame(game.doc)?.pos.fen).toBe(game.pos.fen)
    }
    expect(accepted).toBeGreaterThan(20)
  })

  it('PLY-02 partida encerrada não aceita mais lance', () => {
    const over = play(start(), SCHOLAR)
    expect(playMove(over, 'e8f7', LATER)).toEqual({ ok: false, reason: 'finished' })
    expect(playMove(resign(start(), LATER), 'e2e4', LATER)).toEqual({ ok: false, reason: 'finished' })
  })
})

describe('fim de partida', () => {
  it('PLY-04 xeque-mate encerra com vitória de quem deu o mate', () => {
    expect(outcome(open('R5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1'))).toEqual({
      over: true,
      winner: 'white',
      reason: 'checkmate',
    })
    expect(outcome(open('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3'))).toEqual({
      over: true,
      winner: 'black',
      reason: 'checkmate',
    })
  })

  it('PLY-04 afogamento, material insuficiente e a regra dos 50 lances encerram em empate, cada um com o seu motivo', () => {
    expect(outcome(open('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'))).toEqual({ over: true, winner: null, reason: 'stalemate' })
    expect(outcome(open('4k3/8/8/8/8/8/8/4K3 w - - 0 1'))).toEqual({
      over: true,
      winner: null,
      reason: 'insufficient_material',
    })
    expect(outcome(open('4k3/8/8/8/8/8/8/4KN2 b - - 0 1'))).toEqual({
      over: true,
      winner: null,
      reason: 'insufficient_material',
    })
    expect(outcome(open('4k3/8/8/8/8/8/8/R3K3 w - - 100 80'))).toEqual({
      over: true,
      winner: null,
      reason: 'fifty_moves',
    })
  })

  it('PLY-04 posição que não acabou segue em jogo: inicial, xeque simples, 99 meios-lances, torre contra rei', () => {
    expect(outcome(startPosition())).toEqual({ over: false })
    expect(outcome(open('4k3/8/8/8/8/8/8/R3K3 w - - 99 80'))).toEqual({ over: false })
    expect(outcome(open('rnbqkbnr/ppp2ppp/8/1B1pp3/4P3/8/PPPP1PPP/RNBQK1NR b KQkq - 1 3'))).toEqual({ over: false })
    expect(outcome(open('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1'))).toEqual({ over: false })
  })

  it('PLY-04 a terceira ocorrência da mesma posição encerra em empate por tripla repetição; a segunda, não', () => {
    const twice = play(start(), KNIGHTS_OUT_AND_BACK)
    expect(twice.finish).toBeNull()
    expect(outcome(twice.pos)).toEqual({ over: false })

    const thrice = play(twice, KNIGHTS_OUT_AND_BACK)
    expect(outcome(thrice.pos)).toEqual({ over: true, winner: null, reason: 'threefold' })
    expect(thrice.finish).toEqual({ result: 'draw', reason: 'threefold' })
    expect(thrice.doc.status).toBe('finished')
  })

  it('PLY-04 o xeque-mate vale antes do empate: mate no centésimo meio-lance é vitória', () => {
    expect(outcome(open('R5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 100 90'))).toEqual({
      over: true,
      winner: 'white',
      reason: 'checkmate',
    })
  })

  it('PLY-04 o lance que dá mate encerra a partida: vitória de quem joga de brancas, derrota de quem joga de pretas', () => {
    const asWhite = play(start('white'), SCHOLAR)
    expect(asWhite.doc.status).toBe('finished')
    expect(asWhite.finish).toEqual({ result: 'win', reason: 'checkmate' })

    const asBlack = play(start('black'), SCHOLAR)
    expect(asBlack.finish).toEqual({ result: 'loss', reason: 'checkmate' })

    expect(play(start('white'), FOOL).finish).toEqual({ result: 'loss', reason: 'checkmate' })
    expect(play(start('black'), FOOL).finish).toEqual({ result: 'win', reason: 'checkmate' })
  })

  it('PLY-04 o lance que afoga o rei encerra em empate por afogamento, para as duas cores', () => {
    const before = play(start('white'), STALEMATE.slice(0, -1))
    expect(before.finish).toBeNull()
    const after = play(before, STALEMATE.slice(-1))
    expect(after.finish).toEqual({ result: 'draw', reason: 'stalemate' })
    expect(after.doc.status).toBe('finished')
    expect(play(start('black'), STALEMATE).finish).toEqual({ result: 'draw', reason: 'stalemate' })
  })

  it('PLY-04 o resultado é o da pessoa: vence quando a cor dela vence, perde quando a outra vence, empata sem vencedor', () => {
    const white = start('white').doc
    const black = start('black').doc
    expect(resultFor(white, { over: true, winner: 'white', reason: 'checkmate' })).toEqual({
      result: 'win',
      reason: 'checkmate',
    })
    expect(resultFor(black, { over: true, winner: 'white', reason: 'checkmate' })).toEqual({
      result: 'loss',
      reason: 'checkmate',
    })
    for (const reason of ['stalemate', 'threefold', 'fifty_moves', 'insufficient_material'] as const) {
      expect(resultFor(white, { over: true, winner: null, reason })).toEqual({ result: 'draw', reason })
    }
    expect(resultFor(white, { over: false })).toBeNull()
  })

  it('PLY-04 todo motivo de fim tem nome em português', () => {
    expect(texts.reason).toEqual({
      checkmate: 'Xeque-mate',
      stalemate: 'Afogamento',
      threefold: 'Tripla repetição',
      fifty_moves: 'Regra dos 50 lances',
      insufficient_material: 'Material insuficiente',
      resignation: 'Desistência',
    })
    expect(texts.result).toEqual({ win: 'Vitória', loss: 'Derrota', draw: 'Empate' })
  })
})

describe('desistir', () => {
  it('PLY-05 desistir encerra a partida como derrota por desistência, em qualquer momento e com qualquer cor', () => {
    for (const color of ['white', 'black'] as const) {
      for (const moves of [[], ['e2e4'], ['e2e4', 'e7e5', 'g1f3']]) {
        const game = play(start(color), moves)
        const ended = resign(game, LATER)
        expect(ended.finish).toEqual({ result: 'loss', reason: 'resignation' })
        expect(ended.doc.status).toBe('finished')
        expect(ended.doc.moves).toEqual(moves)
        expect(ended.doc.updatedAt).toBe('2026-12-20T12:00:05.000Z')
        expect(ended.pos.fen).toBe(game.pos.fen)
      }
    }
  })

  it('PLY-05 desistir de partida já encerrada não muda o resultado', () => {
    const won = play(start('white'), SCHOLAR)
    expect(resign(won, LATER)).toBe(won)
  })
})

describe('voltar lance', () => {
  it('PLY-06 na vez da pessoa, volta o último par: o lance dela e a resposta da CPU', () => {
    const game = play(start('white'), ['e2e4', 'e7e5', 'g1f3', 'b8c6'], NOW)
    expect(canTakeback(game)).toBe(true)
    const back = takeback(game, LATER)
    expect(back.doc.moves).toEqual(['e2e4', 'e7e5'])
    expect(back.moves.map((move) => move.san)).toEqual(['e4', 'e5'])
    expect(back.pos.fen).toBe(play(start('white'), ['e2e4', 'e7e5']).pos.fen)
    expect(back.doc.updatedAt).toBe('2026-12-20T12:00:05.000Z')
    expect(humanToMove(back)).toBe(true)

    // de novo, até o começo; depois não há mais o que voltar
    const first = takeback(back, LATER)
    expect(first.doc.moves).toEqual([])
    expect(first.pos.fen).toBe(START_FEN)
    expect(canTakeback(first)).toBe(false)
    expect(takeback(first, LATER)).toBe(first)
  })

  it('PLY-06 se a CPU ainda não respondeu, volta só o lance da pessoa e a vez volta a ser dela', () => {
    const waiting = play(start('white'), ['e2e4', 'e7e5', 'g1f3'])
    expect(humanToMove(waiting)).toBe(false)
    const back = takeback(waiting, LATER)
    expect(back.doc.moves).toEqual(['e2e4', 'e7e5'])
    expect(humanToMove(back)).toBe(true)
  })

  it('PLY-06 de pretas, o primeiro lance da CPU não se volta: só o par que tem lance da pessoa', () => {
    const opened = play(start('black'), ['e2e4'])
    expect(humanToMove(opened)).toBe(true)
    expect(canTakeback(opened)).toBe(false)
    expect(takeback(opened, LATER)).toBe(opened)

    const pair = play(opened, ['e7e5', 'g1f3'])
    const back = takeback(pair, LATER)
    expect(back.doc.moves).toEqual(['e2e4'])
    expect(humanToMove(back)).toBe(true)

    const waiting = play(opened, ['e7e5'])
    expect(takeback(waiting, LATER).doc.moves).toEqual(['e2e4'])
  })

  it('PLY-06 com "Permitir voltar lance" desligado, nada volta; ligando o ajuste, volta', () => {
    const locked = play(start('white', false), ['e2e4', 'e7e5'])
    expect(canTakeback(locked)).toBe(false)
    expect(takeback(locked, LATER)).toBe(locked)

    const unlocked = setAllowTakeback(locked, true)
    expect(canTakeback(unlocked)).toBe(true)
    expect(takeback(unlocked, LATER).doc.moves).toEqual([])
    // aplicar o ajuste do aparelho não faz desta a cópia mais nova da partida
    expect(unlocked.doc.updatedAt).toBe(locked.doc.updatedAt)
    expect(setAllowTakeback(unlocked, true)).toBe(unlocked)
  })

  it('PLY-06 voltar desfaz a repetição: a posição que voltou deixa de contar para a tripla repetição', () => {
    // depois de Cg1 a posição (cavalo preto em f6, vez das pretas) ocorreu duas vezes
    const almost = play(start('white'), [...KNIGHTS_OUT_AND_BACK, 'g1f3', 'g8f6', 'f3g1'])
    const back = takeback(almost, LATER)
    expect(back.doc.moves).toEqual([...KNIGHTS_OUT_AND_BACK, 'g1f3', 'g8f6'])
    // jogar Cg1 de novo é a segunda ocorrência, não a terceira
    const again = play(back, ['f3g1'])
    expect(again.finish).toBeNull()
    expect(play(again, ['f6g8']).finish).toEqual({ result: 'draw', reason: 'threefold' })
  })

  it('PLY-06 partida encerrada não volta lance', () => {
    const over = play(start('white'), FOOL)
    expect(canTakeback(over)).toBe(false)
    expect(takeback(over, LATER)).toBe(over)
    expect(canTakeback(resign(play(start('white'), ['e2e4', 'e7e5']), LATER))).toBe(false)
  })
})

describe('nível durante a partida', () => {
  it('PLY-01 trocar o nível vale para os próximos lances da CPU e não mexe na posição', () => {
    const game = play(start('white'), ['e2e4', 'e7e5'], NOW)
    const harder = setLevel(game, 6, LATER)
    expect(harder.doc.level).toBe(6)
    expect(harder.doc.moves).toEqual(['e2e4', 'e7e5'])
    expect(harder.pos).toBe(game.pos)
    expect(harder.doc.updatedAt).toBe('2026-12-20T12:00:05.000Z')
    expect(setLevel(harder, 6, NOW)).toBe(harder)
    expect(() => setLevel(game, 9, LATER)).toThrow()
  })
})

describe('partida salva', () => {
  it('PLY-08 o documento guardado refaz a mesma posição, os mesmos lances e de quem é a vez', () => {
    const game = play(start('black'), ['d2d4', 'g8f6', 'c2c4', 'e7e6', 'b1c3'])
    const saved: GameDoc = JSON.parse(JSON.stringify(game.doc))
    expect(GameDocSchema.safeParse(saved).success).toBe(true)

    const opened = openGame(saved)
    expect(opened).not.toBeNull()
    expect(opened?.pos.fen).toBe(game.pos.fen)
    expect(opened?.moves).toEqual(game.moves)
    expect(opened?.doc).toEqual(game.doc)
    expect(opened?.finish).toBeNull()
    expect(opened && turnOf(opened.pos)).toBe('black')
    expect(opened && humanToMove(opened)).toBe(true)
  })

  it('PLY-08 reabrir mantém o histórico de posições: a repetição continua contando depois de salvar e abrir', () => {
    const game = play(start('white'), [...KNIGHTS_OUT_AND_BACK, 'g1f3', 'g8f6', 'f3g1'])
    const opened = openGame(JSON.parse(JSON.stringify(game.doc)))
    if (!opened) throw new Error('a partida devia abrir')
    expect(play(opened, ['f6g8']).finish).toEqual({ result: 'draw', reason: 'threefold' })
  })

  it('PLY-08 partida encerrada abre encerrada, com o mesmo resultado: por mate e por desistência', () => {
    const mated = openGame(play(start('white'), FOOL).doc)
    expect(mated?.finish).toEqual({ result: 'loss', reason: 'checkmate' })

    const resigned = openGame(resign(play(start('white'), ['e2e4', 'e7e5']), LATER).doc)
    expect(resigned?.finish).toEqual({ result: 'loss', reason: 'resignation' })
    expect(resigned?.doc.status).toBe('finished')
  })

  it('N1 partida salva com lance ilegal não abre, e posição final guardada como "em andamento" abre encerrada', () => {
    const base = start('white').doc
    expect(openGame({ ...base, moves: ['e2e4', 'e7e5', 'e4e5'] })).toBeNull()
    expect(openGame({ ...base, moves: ['e2e5'] })).toBeNull()
    expect(openGame({ ...base, moves: ['e7e5'] })).toBeNull()

    const stale = openGame({ ...base, status: 'in_progress', moves: SCHOLAR })
    expect(stale?.finish).toEqual({ result: 'win', reason: 'checkmate' })
    expect(stale?.doc.status).toBe('finished')
  })
})

describe('partida terminada', () => {
  it('PLY-10 a partida encerrada gera o evento game.finished com nível, cor, resultado, motivo e número de lances', () => {
    const won = play(newGame({ level: 4, color: 'white', allowTakeback: true, now: NOW }, seededRng(3)), SCHOLAR)
    const payload = finishedPayload(won)
    expect(payload).toEqual({
      gameId: won.doc.gameId,
      level: 4,
      color: 'white',
      result: 'win',
      reason: 'checkmate',
      plies: 7,
    })
    expect(EventPayloadSchemas['game.finished'].safeParse(payload).success).toBe(true)

    const resigned = finishedPayload(resign(start('black'), LATER))
    expect(resigned).toMatchObject({ level: 1, color: 'black', result: 'loss', reason: 'resignation', plies: 0 })
    expect(EventPayloadSchemas['game.finished'].safeParse(resigned).success).toBe(true)

    expect(finishedPayload(play(start(), ['e2e4']))).toBeNull()
  })

  it('PLY-10 os lances da partida saem em notação algébrica, com as letras das peças em português', () => {
    expect(moveListPtBr(play(start(), SCHOLAR).moves)).toBe('1. e4 e5 2. Bc4 Cc6 3. Dh5 Cf6 4. Dxf7#')
    expect(moveListPtBr(play(start(), STALEMATE).moves)).toBe(
      '1. e3 a5 2. Dh5 Ta6 3. Dxa5 h5 4. h4 Tah6 5. Dxc7 f6 6. Dxd7+ Rf7 7. Dxb7 Dd3 8. Dxb8 Dh7 9. Dxc8 Rg6 10. De6',
    )
  })
})
