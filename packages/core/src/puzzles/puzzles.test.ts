import { describe, expect, it } from 'vitest'
import type { Puzzle } from '../contract/content'
import type { EventPayload } from '../contract/events'
import { emptyProgressState } from '../contract/progress'
import { celebrations } from '../progress/celebrations'
import { newEvent } from '../progress/event'
import { foldEvents } from '../progress/fold'
import { levelOf } from '../progress/level'
import { buildSnapshot, EMPTY_TRAIL } from '../progress/snapshot'
import { seededRng } from '../random'
import { judgePuzzleMove, OPPONENT_REPLY_MS } from './judge'
import { BATCH_REFILL_BELOW, nextFromBatch, pickPuzzles, usefulInBatch } from './pick'
import { ratingDelta } from './rating'
import { type PuzzleRun, playPuzzleMove, playPuzzleReply, puzzleOutcome, startPuzzle, takePuzzleHint } from './run'

function puzzle(id: string, rating: number, extra: Partial<Puzzle> = {}): Puzzle {
  return {
    id,
    fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
    lastMove: 'g7g8',
    solution: ['a1a8'],
    rating,
    goal: { type: 'mate', moves: 1 },
    themes: ['mateIn1'],
    source: 'lichess',
    sourceUrl: `https://lichess.org/training/${id}`,
    license: 'CC0-1.0',
    ...extra,
  }
}

/** Mate em 2 de corredor: a dama entrega em e8, a torre preta captura, a torre branca dá mate. */
const TWO_MOVES = puzzle('dois', 900, {
  fen: '3r2k1/5ppp/8/8/8/8/4Q1PP/4R1K1 w - - 0 1',
  lastMove: 'd7d8',
  solution: ['e2e8', 'd8e8', 'e1e8'],
  goal: { type: 'mate', moves: 2 },
  themes: ['mateIn2', 'backRankMate'],
})

/** Três mates em 1 na mesma posição: a dama em g7, h7 ou em qualquer casa livre da oitava fileira. */
const MANY_MATES = puzzle('varios', 700, {
  fen: '7k/Q7/6K1/8/8/8/8/8 w - - 0 1',
  lastMove: 'g8h8',
  solution: ['a7g7'],
})

function start(item: Puzzle): PuzzleRun {
  const run = startPuzzle(item)
  if (!run) throw new Error(`o quebra-cabeça ${item.id} não abre`)
  return run
}

describe('ratingDelta', () => {
  it('PUZ-06 acerto limpo com rating igual ao do quebra-cabeça ganha 12', () => {
    expect(ratingDelta(600, 600, 'clean')).toBe(12)
    expect(ratingDelta(1480, 1480, 'clean')).toBe(12)
  })

  it('PUZ-06 quebra-cabeça mais difícil ganha mais, mais fácil ganha menos, e o acerto limpo ganha ao menos 1', () => {
    expect(ratingDelta(600, 700, 'clean')).toBe(15)
    expect(ratingDelta(600, 800, 'clean')).toBe(18)
    expect(ratingDelta(700, 600, 'clean')).toBe(9)
    expect(ratingDelta(800, 600, 'clean')).toBe(6)
    expect(ratingDelta(2000, 400, 'clean')).toBe(1)
    expect(ratingDelta(600, 4000, 'clean')).toBe(24)
  })

  it('PUZ-06 com erro ou com dica o ganho é 0, e nenhum resultado tira pontos', () => {
    for (const player of [600, 900, 1500, 2000]) {
      for (const rating of [400, player - 100, player, player + 100, 2199]) {
        expect(ratingDelta(player, rating, 'retry')).toBe(0)
        expect(ratingDelta(player, rating, 'help')).toBe(0)
        expect(ratingDelta(player, rating, 'clean')).toBeGreaterThanOrEqual(1)
      }
    }
  })
})

describe('rating no progresso', () => {
  const at = { now: new Date('2026-12-20T15:00:00.000Z'), tz: 'America/Sao_Paulo', random: seededRng(7) }
  const solved = (payload: EventPayload<'puzzle.solved'>, minute: number) =>
    newEvent('puzzle.solved', payload, { ...at, now: new Date(at.now.getTime() + minute * 60_000) })

  it('PUZ-06 resolver limpo soma ao rating, guarda a variação e conta o dia; com erro ou dica o rating não muda', () => {
    const clean = foldEvents([solved({ puzzleId: 'a', puzzleRating: 600, misses: 0, hintUsed: false }, 0)])
    expect(clean.puzzles.rating).toBe(612)
    expect(clean.puzzles.last).toEqual({ puzzleId: 'a', delta: 12 })
    expect(clean.activeDates).toEqual(['2026-12-20'])

    const withMiss = foldEvents([solved({ puzzleId: 'a', puzzleRating: 600, misses: 2, hintUsed: false }, 0)])
    expect(withMiss.puzzles.rating).toBe(600)
    expect(withMiss.puzzles.last).toEqual({ puzzleId: 'a', delta: 0 })
    expect(withMiss.activeDates).toEqual(['2026-12-20'])

    const withHint = foldEvents([solved({ puzzleId: 'a', puzzleRating: 600, misses: 0, hintUsed: true }, 0)])
    expect(withHint.puzzles.rating).toBe(600)
    expect(withHint.puzzles.solved).toEqual({ a: 'help' })
  })

  it('PUZ-06 o rating só sobe: uma sequência de acertos, erros e dicas nunca o faz cair', () => {
    const rng = seededRng(11)
    const events = Array.from({ length: 60 }, (_, index) =>
      solved(
        {
          puzzleId: `p${index}`,
          puzzleRating: 500 + Math.floor(rng() * 400),
          misses: rng() < 0.4 ? 1 : 0,
          hintUsed: rng() < 0.3,
        },
        index,
      ),
    )
    let previous = 600
    for (let count = 1; count <= events.length; count++) {
      const rating = foldEvents(events.slice(0, count)).puzzles.rating
      expect(rating).toBeGreaterThanOrEqual(previous)
      previous = rating
    }
    expect(previous).toBeGreaterThan(600)
  })

  it('MAS-06 o acerto que leva o rating de 792 a 804 sobe a pessoa do nível 1 para o 2 e gera a comemoração', () => {
    const base = emptyProgressState()
    base.puzzles.rating = 792
    const next = foldEvents([solved({ puzzleId: 'a', puzzleRating: 800, misses: 0, hintUsed: false }, 0)], base)
    expect(next.puzzles.rating).toBe(804)
    expect([levelOf(792), levelOf(804)]).toEqual([1, 2])

    const input = { today: '2026-12-20', trail: EMPTY_TRAIL, openings: [] }
    expect(celebrations(buildSnapshot(base, input), buildSnapshot(next, input))).toEqual([
      { kind: 'level_up', level: 2 },
    ])
    // com dica o rating não anda, então não há o que comemorar
    const helped = foldEvents([solved({ puzzleId: 'a', puzzleRating: 800, misses: 0, hintUsed: true }, 0)], base)
    expect(celebrations(buildSnapshot(base, input), buildSnapshot(helped, input))).toEqual([])
  })
})

describe('pickPuzzles', () => {
  const pool = [
    ...Array.from({ length: 30 }, (_, index) => puzzle(`perto${index}`, 500 + index * 6)),
    puzzle('borda-baixa', 500),
    puzzle('borda-alta', 700),
    puzzle('abaixo', 499),
    puzzle('acima', 701),
    ...Array.from({ length: 30 }, (_, index) => puzzle(`longe${index}`, 1200 + index)),
  ]

  it('PUZ-05 todo quebra-cabeça sorteado fica a até 100 pontos do rating, com as bordas incluídas', () => {
    const picked = pickPuzzles(pool, { rating: 600, count: 40, exclude: [] }, seededRng(1))
    expect(picked).toHaveLength(32)
    for (const item of picked) expect(Math.abs(item.rating - 600)).toBeLessThanOrEqual(100)
    const ids = picked.map((item) => item.id)
    expect(ids).toContain('borda-baixa')
    expect(ids).toContain('borda-alta')
    expect(ids).not.toContain('abaixo')
    expect(ids).not.toContain('acima')
  })

  it('PUZ-05 entrega a quantidade pedida, sem repetir item, e o sorteio muda com a semente', () => {
    const first = pickPuzzles(pool, { rating: 600, count: 20, exclude: [] }, seededRng(1))
    const second = pickPuzzles(pool, { rating: 600, count: 20, exclude: [] }, seededRng(2))
    expect(first).toHaveLength(20)
    expect(new Set(first.map((item) => item.id)).size).toBe(20)
    expect(first.map((item) => item.id)).not.toEqual(second.map((item) => item.id))
    expect(pickPuzzles(pool, { rating: 600, count: 1, exclude: [] }, seededRng(1))).toHaveLength(1)
  })

  it('PUZ-05 não repete os já resolvidos enquanto houver quebra-cabeça novo na janela', () => {
    const exclude = Array.from({ length: 10 }, (_, index) => `perto${index}`)
    const picked = pickPuzzles(pool, { rating: 600, count: 20, exclude }, seededRng(3))
    expect(picked).toHaveLength(20)
    for (const item of picked) expect(exclude).not.toContain(item.id)
  })

  it('PUZ-05 quando faltam novos, completa com resolvidos da mesma janela e nunca sai dela', () => {
    const exclude = pool.filter((item) => item.id !== 'perto0' && item.id !== 'perto1').map((item) => item.id)
    const picked = pickPuzzles(pool, { rating: 600, count: 20, exclude }, seededRng(4))
    expect(picked).toHaveLength(20)
    // os dois novos vêm primeiro; o resto é repetição da janela
    expect(
      picked
        .slice(0, 2)
        .map((item) => item.id)
        .sort(),
    ).toEqual(['perto0', 'perto1'])
    for (const item of picked) expect(Math.abs(item.rating - 600)).toBeLessThanOrEqual(100)
  })

  it('PUZ-05 sem nada na janela o lote vem vazio em vez de trazer outra dificuldade', () => {
    expect(pickPuzzles(pool, { rating: 1900, count: 20, exclude: [] }, seededRng(5))).toEqual([])
  })
})

describe('nextFromBatch', () => {
  const batch = [puzzle('a', 610), puzzle('b', 640), puzzle('c', 705), puzzle('d', 690)]

  it('PUZ-05 mostra o primeiro do lote que a pessoa ainda não resolveu', () => {
    expect(nextFromBatch(batch, 600, [])?.id).toBe('a')
    expect(nextFromBatch(batch, 600, ['a'])?.id).toBe('b')
  })

  it('PUZ-05 pula o que saiu da janela quando o rating mudou', () => {
    // em 600, "c" (705) está fora; em 720, "a" (610) saiu e "c" entrou
    expect(nextFromBatch(batch, 600, ['a', 'b'])?.id).toBe('d')
    expect(nextFromBatch(batch, 720, [])?.id).toBe('b')
    expect(nextFromBatch(batch, 811, [])).toBeNull()
  })

  it('PUZ-05 só com resolvidos na janela, repete um deles; sem nada na janela, não há próximo', () => {
    expect(nextFromBatch(batch, 600, ['a', 'b', 'd'])?.id).toBe('a')
    expect(nextFromBatch([], 600, [])).toBeNull()
  })

  it('PUZ-05 o lote pede reposição quando sobram menos de 5 novos dentro da janela', () => {
    expect(BATCH_REFILL_BELOW).toBe(5)
    expect(usefulInBatch(batch, 600, [])).toBe(3)
    expect(usefulInBatch(batch, 600, ['a'])).toBe(2)
    expect(usefulInBatch(batch, 720, [])).toBe(3)
  })
})

describe('juiz do lance', () => {
  it('PUZ-02 o lance esperado é certo', () => {
    expect(judgePuzzleMove(start(TWO_MOVES).pos, 'e2e8', 'e2e8')).toBe('correct')
  })

  it('PUZ-02 no mate, qualquer lance que dê xeque-mate vale como certo', () => {
    const pos = start(MANY_MATES).pos
    expect(judgePuzzleMove(pos, 'a7g7', 'a7g7')).toBe('correct')
    expect(judgePuzzleMove(pos, 'a7h7', 'a7g7')).toBe('correct')
    expect(judgePuzzleMove(pos, 'a7a8', 'a7g7')).toBe('correct')
  })

  it('PUZ-03 lance legal que não é o esperado nem dá mate é errado, e lance ilegal também', () => {
    const pos = start(MANY_MATES).pos
    expect(judgePuzzleMove(pos, 'a7a1', 'a7g7')).toBe('wrong')
    expect(judgePuzzleMove(pos, 'a7f7', 'a7g7')).toBe('wrong')
    expect(judgePuzzleMove(pos, 'a7c6', 'a7g7')).toBe('wrong')
    expect(judgePuzzleMove(pos, 'zz', 'a7g7')).toBe('wrong')
  })
})

describe('quebra-cabeça em andamento', () => {
  it('PUZ-01 abre na posição do quebra-cabeça, com a vez de quem joga e o lance do adversário marcado', () => {
    const run = start(TWO_MOVES)
    expect(run.pos.fen).toBe(TWO_MOVES.fen)
    expect(run.color).toBe('white')
    expect(run.phase).toBe('your_turn')
    expect(run.lastMove).toBe('d7d8')
    expect(start(puzzle('pretas', 600, { fen: '6k1/5ppp/8/8/8/8/r4PPP/6K1 b - - 0 1' })).color).toBe('black')
    expect(startPuzzle(puzzle('sem-rei', 600, { fen: '8/8/8/8/8/8/8/R7 w - - 0 1' }))).toBeNull()
  })

  it('PUZ-02 o lance certo com solução pela frente passa a vez ao adversário, que responde e devolve a vez', () => {
    const first = playPuzzleMove(start(TWO_MOVES), 'e2e8')
    expect(first.verdict).toBe('correct')
    expect(first.run.phase).toBe('reply')
    expect(first.run.lastMove).toBe('e2e8')

    const reply = playPuzzleReply(first.run)
    expect(reply.move?.uci).toBe('d8e8')
    expect(reply.run.phase).toBe('your_turn')
    expect(reply.run.lastMove).toBe('d8e8')
    expect(reply.run.pos.fen).toBe('4r1k1/5ppp/8/8/8/8/6PP/4R1K1 w - - 0 2')

    const last = playPuzzleMove(reply.run, 'e1e8')
    expect(last.verdict).toBe('correct')
    expect(last.run.phase).toBe('solved')
  })

  it('PUZ-02 a resposta do adversário é marcada para sair antes dos 700 ms', () => {
    expect(OPPONENT_REPLY_MS).toBeGreaterThan(0)
    expect(OPPONENT_REPLY_MS).toBeLessThanOrEqual(700)
  })

  it('PUZ-02 enquanto o adversário não responde, o lance da pessoa não entra', () => {
    const waiting = playPuzzleMove(start(TWO_MOVES), 'e2e8').run
    const early = playPuzzleMove(waiting, 'e1e7')
    expect(early.verdict).toBe('ignored')
    expect(early.run).toBe(waiting)
  })

  it('PUZ-02 mate fora da linha esperada também resolve o quebra-cabeça', () => {
    const played = playPuzzleMove(start(MANY_MATES), 'a7b8')
    expect(played.verdict).toBe('correct')
    expect(played.run.phase).toBe('solved')
  })

  it('PUZ-03 o lance errado deixa a posição como estava e conta um erro; o certo continua valendo depois', () => {
    const run = start(TWO_MOVES)
    const wrong = playPuzzleMove(run, 'e2e7')
    expect(wrong.verdict).toBe('wrong')
    expect(wrong.run.pos.fen).toBe(run.pos.fen)
    expect(wrong.run.phase).toBe('your_turn')
    expect(wrong.run.misses).toBe(1)

    const again = playPuzzleMove(wrong.run, 'e2a6')
    expect(again.run.misses).toBe(2)

    const right = playPuzzleMove(again.run, 'e2e8')
    expect(right.verdict).toBe('correct')
    expect(right.run.misses).toBe(2)
    expect(puzzleOutcome(right.run)).toBe('retry')
  })

  it('PUZ-03 lance ilegal não é contado como erro: o tabuleiro já o recusou', () => {
    const run = start(TWO_MOVES)
    const illegal = playPuzzleMove(run, 'e2e9')
    expect(illegal.verdict).toBe('ignored')
    expect(playPuzzleMove(run, 'g1g2').run.misses).toBe(0)
  })

  it('PUZ-04 a dica aponta a casa da peça a mover e marca o quebra-cabeça como resolvido com ajuda', () => {
    const run = start(TWO_MOVES)
    expect(puzzleOutcome(run)).toBe('clean')
    const hinted = takePuzzleHint(run)
    expect(hinted.square).toBe('e2')
    expect(hinted.run.hintUsed).toBe(true)
    expect(puzzleOutcome(hinted.run)).toBe('help')

    // no segundo lance da pessoa, a dica aponta a outra peça
    const second = playPuzzleReply(playPuzzleMove(hinted.run, 'e2e8').run).run
    expect(takePuzzleHint(second).square).toBe('e1')
    // com dica e com erro, continua sendo "com ajuda"
    expect(puzzleOutcome({ misses: 3, hintUsed: true })).toBe('help')
  })

  it('PUZ-04 depois de resolvido não há mais dica', () => {
    const solved = playPuzzleMove(start(MANY_MATES), 'a7g7').run
    const hinted = takePuzzleHint(solved)
    expect(hinted.square).toBeNull()
    expect(hinted.run.hintUsed).toBe(false)
  })
})
