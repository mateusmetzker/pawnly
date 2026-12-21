import { describe, expect, it } from 'vitest'
import { describeMove } from './describe'
import { moveListPtBr, sanPtBr } from './notation'
import { type Position, positionFromFen, replay, startPosition, tryUci } from './position'

function open(fen: string): Position {
  const result = positionFromFen(fen)
  if (!result.ok) throw new Error(`FEN de teste inválido: ${fen}`)
  return result.pos
}

function describeUci(pos: Position, uci: string): string {
  const result = tryUci(pos, uci)
  if (!result.ok) throw new Error(`lance de teste ilegal: ${uci}`)
  return describeMove(result.move)
}

describe('describeMove: o lance em texto para leitores de tela', () => {
  it('UI-05 descreve o lance comum com a peça, a origem e o destino', () => {
    expect(describeUci(startPosition(), 'g1f3')).toBe('Cavalo de g1 para f3')
    expect(describeUci(startPosition(), 'e2e4')).toBe('Peão de e2 para e4')
  })

  it('UI-05 descreve a captura dizendo a peça capturada', () => {
    expect(describeUci(open('4k3/8/8/4p3/8/5N2/8/4K3 w - - 0 1'), 'f3e5')).toBe('Cavalo de f3 captura peão em e5')
    expect(describeUci(open('rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3'), 'e5f6')).toBe(
      'Peão de e5 captura peão em f6, en passant',
    )
  })

  it('UI-05 descreve o roque pequeno e o grande', () => {
    const pos = open('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1')
    expect(describeUci(pos, 'e1g1')).toBe('Roque pequeno')
    expect(describeUci(pos, 'e1c1')).toBe('Roque grande')
  })

  it('UI-05 descreve a promoção, o xeque e o xeque-mate', () => {
    expect(describeUci(open('8/4P1k1/8/8/8/8/8/4K3 w - - 0 1'), 'e7e8q')).toBe('Peão de e7 para e8, promove a Dama')
    expect(describeUci(open('r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1'), 'd5c7')).toBe('Cavalo de d5 para c7, xeque')
    expect(describeUci(open('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1'), 'a1a8')).toBe('Torre de a1 para a8, xeque-mate')
    expect(describeUci(open('6k1/4P3/6K1/8/8/8/8/8 w - - 0 1'), 'e7e8q')).toBe(
      'Peão de e7 para e8, promove a Dama, xeque-mate',
    )
  })
})

describe('notação em PT-BR', () => {
  it('PLY-10 troca as letras inglesas pelas de PT-BR e deixa peão e roque como estão', () => {
    expect(sanPtBr('Nf3')).toBe('Cf3')
    expect(sanPtBr('Rxe1+')).toBe('Txe1+')
    expect(sanPtBr('Qh5#')).toBe('Dh5#')
    expect(sanPtBr('Kd2')).toBe('Rd2')
    expect(sanPtBr('Bb5')).toBe('Bb5')
    expect(sanPtBr('e8=Q')).toBe('e8=D')
    expect(sanPtBr('exd5')).toBe('exd5')
    expect(sanPtBr('O-O')).toBe('O-O')
    expect(sanPtBr('O-O-O+')).toBe('O-O-O+')
    expect(sanPtBr('Nbd2')).toBe('Cbd2')
  })

  it('PLY-10 escreve a lista de lances com o número de cada um', () => {
    const game = replay(startPosition(), ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5'])
    if (!game.ok) throw new Error('replay de teste falhou')
    expect(moveListPtBr(game.moves)).toBe('1. e4 e5 2. Cf3 Cc6 3. Bb5')
    expect(moveListPtBr([])).toBe('')
  })
})
