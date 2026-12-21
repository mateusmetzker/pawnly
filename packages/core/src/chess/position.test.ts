import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { randomInt, seededRng } from '../random'
import {
  FILES,
  isCheckmate,
  isFiftyMoves,
  isInsufficientMaterial,
  isStalemate,
  isThreefold,
  legalDests,
  legalMoves,
  type Position,
  positionFromFen,
  RANKS,
  replay,
  START_FEN,
  startPosition,
  tryMove,
  trySan,
  tryUci,
} from './position'

const SQUARES = FILES.flatMap((file) => RANKS.map((rank) => `${file}${rank}`))
const PROMOTIONS = [undefined, 'q', 'r', 'b', 'n'] as const

function open(fen: string): Position {
  const result = positionFromFen(fen)
  if (!result.ok) throw new Error(`FEN de teste inválido: ${fen}`)
  return result.pos
}

/** Os lances legais segundo o chess.js, que é o oráculo de N1. */
function oracle(fen: string): Map<string, string> {
  const moves = new Map<string, string>()
  for (const move of new Chess(fen).moves({ verbose: true })) {
    moves.set(`${move.from}${move.to}${move.promotion ?? ''}`, move.after)
  }
  return moves
}

/** Confere uma lista de candidatos contra o oráculo e devolve as divergências. */
function mismatches(pos: Position, candidates: { from: string; to: string; promotion?: string }[]): string[] {
  const legal = oracle(pos.fen)
  const before = pos.fen
  const found: string[] = []
  for (const candidate of candidates) {
    const uci = `${candidate.from}${candidate.to}${candidate.promotion ?? ''}`
    const result = tryMove(pos, candidate)
    if (result.ok !== legal.has(uci)) found.push(`${before} ${uci}: aceito=${result.ok}, legal=${legal.has(uci)}`)
    if (result.ok && result.pos.fen !== legal.get(uci)) found.push(`${before} ${uci}: posição final diferente`)
    if (!result.ok && 'pos' in result) found.push(`${before} ${uci}: recusa devolveu posição`)
    if (pos.fen !== before) found.push(`${before} ${uci}: a posição de entrada mudou`)
  }
  return found
}

function everyCandidate(): { from: string; to: string; promotion?: string }[] {
  const all: { from: string; to: string; promotion?: string }[] = []
  for (const from of SQUARES) {
    for (const to of SQUARES) {
      for (const promotion of PROMOTIONS) all.push(promotion ? { from, to, promotion } : { from, to })
    }
  }
  return all
}

describe('tryMove: a única porta de mudança de posição', () => {
  it('PLY-02 em posições de jogos aleatórios com semente, aceita exatamente os lances legais e a recusa deixa a posição igual', () => {
    const rng = seededRng(20261220)
    const found: string[] = []
    let checkedPositions = 0
    for (let game = 0; game < 10; game++) {
      let pos = startPosition()
      for (let ply = 0; ply < 70; ply++) {
        const legal = [...oracle(pos.fen).keys()]
        if (legal.length === 0) break
        // Todo lance legal, mais 120 pares de casas sorteados (quase todos ilegais).
        const candidates: { from: string; to: string; promotion?: string }[] = legal.map((uci) => {
          const promotion = uci.slice(4)
          return promotion
            ? { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion }
            : { from: uci.slice(0, 2), to: uci.slice(2, 4) }
        })
        for (let i = 0; i < 120; i++) {
          const promotion = PROMOTIONS[randomInt(rng, PROMOTIONS.length)]
          const from = SQUARES[randomInt(rng, 64)] as string
          const to = SQUARES[randomInt(rng, 64)] as string
          candidates.push(promotion ? { from, to, promotion } : { from, to })
        }
        found.push(...mismatches(pos, candidates))
        checkedPositions++

        const chosen = legal[randomInt(rng, legal.length)] as string
        const next = tryUci(pos, chosen)
        if (!next.ok) throw new Error(`o oráculo diz que ${chosen} é legal em ${pos.fen}`)
        pos = next.pos
      }
    }
    expect(checkedPositions).toBeGreaterThan(400)
    expect(found).toEqual([])
  })

  it('PLY-02 em posições com promoção, roque, en passant e xeque, confere todos os pares de casas e todas as promoções', () => {
    const fens = [
      START_FEN,
      // promoção e captura com promoção
      '1n2k3/P3P3/8/8/8/8/8/4K3 w - - 0 1',
      // roques dos dois lados, um deles passando por casa atacada
      'r3k2r/8/8/8/8/5r2/8/R3K2R w KQkq - 0 1',
      // en passant disponível
      'rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3',
      // rei em xeque: só valem os lances que tiram o xeque
      '4k3/8/8/8/8/8/4r3/R3K3 w Q - 0 1',
      // peça cravada
      '4k3/4r3/8/8/8/8/4B3/4K3 w - - 0 1',
      // vez das pretas
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1',
    ]
    const candidates = everyCandidate()
    for (const fen of fens) {
      expect(mismatches(open(fen), candidates), fen).toEqual([])
    }
  })

  it('PLY-02 recusa o lance ilegal e mantém a posição', () => {
    const pos = startPosition()
    expect(tryMove(pos, { from: 'e2', to: 'e5' })).toEqual({ ok: false, reason: 'illegal' })
    expect(tryMove(pos, { from: 'e7', to: 'e5' })).toEqual({ ok: false, reason: 'illegal' })
    expect(tryMove(pos, { from: 'z9', to: 'e5' })).toEqual({ ok: false, reason: 'illegal' })
    expect(pos.fen).toBe(START_FEN)
  })

  it('PLY-02 recusa promoção sem a peça escolhida e lance comum que pede promoção', () => {
    const pos = open('8/4P1k1/8/8/8/8/8/4K3 w - - 0 1')
    expect(tryMove(pos, { from: 'e7', to: 'e8' })).toEqual({ ok: false, reason: 'illegal' })
    expect(tryMove(pos, { from: 'e1', to: 'e2', promotion: 'q' })).toEqual({ ok: false, reason: 'illegal' })
    const promoted = tryMove(pos, { from: 'e7', to: 'e8', promotion: 'q' })
    expect(promoted.ok && promoted.move.uci).toBe('e7e8q')
    expect(promoted.ok && promoted.pos.fen).toBe('4Q3/6k1/8/8/8/8/8/4K3 b - - 0 1')
  })

  it('PLY-02 o lance aceito devolve a nova posição e a descrição do lance, sem mexer na anterior', () => {
    const pos = startPosition()
    const result = tryMove(pos, { from: 'g1', to: 'f3' })
    expect(result).toMatchObject({
      ok: true,
      pos: { fen: 'rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 1 1' },
      move: {
        from: 'g1',
        to: 'f3',
        uci: 'g1f3',
        san: 'Nf3',
        piece: 'n',
        color: 'white',
        kind: 'normal',
        check: false,
        mate: false,
      },
    })
    expect(pos.fen).toBe(START_FEN)
  })
})

describe('positionFromFen', () => {
  it('PLY-02 não abre posição sem rei, com FEN incompleto ou em que quem não joga está em xeque', () => {
    // o FEN de demonstração do protótipo não tem reis
    expect(positionFromFen('8/8/8/4p3/8/8/8/6N1 w - - 0 1')).toEqual({ ok: false, reason: 'invalid_fen' })
    expect(positionFromFen('4k3/8/8/8/8/8/8/4K3')).toEqual({ ok: false, reason: 'invalid_fen' })
    expect(positionFromFen('nada')).toEqual({ ok: false, reason: 'invalid_fen' })
    // as brancas jogam, mas o rei preto já está em xeque da torre
    expect(positionFromFen('4k3/8/8/8/8/8/8/4RK2 w - - 0 1')).toEqual({ ok: false, reason: 'invalid_fen' })
  })

  it('PLY-02 abre uma posição legal com os dois reis', () => {
    const result = positionFromFen('4k3/8/8/4p3/8/8/8/4K1N1 w - - 0 1')
    expect(result).toMatchObject({ ok: true, pos: { fen: '4k3/8/8/4p3/8/8/8/4K1N1 w - - 0 1' } })
  })
})

describe('lances por UCI, por SAN e replay', () => {
  it('PLY-02 o replay refaz os lances legais e para no primeiro ilegal', () => {
    const good = replay(startPosition(), ['e2e4', 'e7e5', 'g1f3'])
    expect(good.ok && good.pos.fen).toBe('rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2')
    expect(good.ok && good.moves.map((move) => move.san)).toEqual(['e4', 'e5', 'Nf3'])
    expect(replay(startPosition(), ['e2e4', 'e7e5', 'e4e5'])).toEqual({ ok: false, reason: 'illegal', index: 2 })
    expect(replay(startPosition(), ['lixo'])).toEqual({ ok: false, reason: 'illegal', index: 0 })
  })

  it('PLY-02 trySan joga o lance escrito em notação algébrica e recusa o que não é legal', () => {
    const afterE4 = trySan(startPosition(), 'e4')
    expect(afterE4.ok && afterE4.move.uci).toBe('e2e4')
    expect(trySan(startPosition(), 'Nf3').ok).toBe(true)
    expect(trySan(startPosition(), 'Nf6')).toEqual({ ok: false, reason: 'illegal' })
    const castle = trySan(open('4k3/8/8/8/8/8/8/4K2R w K - 0 1'), 'O-O')
    expect(castle.ok && castle.move.kind).toBe('castle_king')
  })

  it('PLY-02 legalDests lista, por casa de origem, só destinos de lances legais', () => {
    const dests = legalDests(startPosition())
    expect(dests.g1?.sort()).toEqual(['f3', 'h3'])
    expect(dests.e2?.sort()).toEqual(['e3', 'e4'])
    expect(dests.e1).toBeUndefined()
    expect(Object.keys(dests)).toHaveLength(10)
    expect(legalMoves(startPosition())).toHaveLength(20)
  })
})

describe('fim de partida: o que a posição sabe dizer', () => {
  it('PLY-04 reconhece xeque-mate e afogamento', () => {
    expect(isCheckmate(open('R5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1'))).toBe(true)
    expect(isCheckmate(startPosition())).toBe(false)
    expect(isStalemate(open('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'))).toBe(true)
    expect(isStalemate(startPosition())).toBe(false)
  })

  it('PLY-04 reconhece material insuficiente e a regra dos 50 lances', () => {
    expect(isInsufficientMaterial(open('4k3/8/8/8/8/8/8/4K3 w - - 0 1'))).toBe(true)
    expect(isInsufficientMaterial(open('4k3/8/8/8/8/8/8/4KB2 w - - 0 1'))).toBe(true)
    expect(isInsufficientMaterial(open('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1'))).toBe(false)
    expect(isFiftyMoves(open('4k3/8/8/8/8/8/8/R3K3 w - - 100 80'))).toBe(true)
    expect(isFiftyMoves(open('4k3/8/8/8/8/8/8/R3K3 w - - 99 80'))).toBe(false)
  })

  it('PLY-04 reconhece a tripla repetição pela sequência de lances', () => {
    const back = ['g1f3', 'g8f6', 'f3g1', 'f6g8']
    const twice = replay(startPosition(), back)
    expect(twice.ok && isThreefold(twice.pos)).toBe(false)
    const thrice = replay(startPosition(), [...back, ...back])
    expect(thrice.ok && isThreefold(thrice.pos)).toBe(true)
  })
})
