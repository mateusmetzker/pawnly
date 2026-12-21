import { describe, expect, it } from 'vitest'
import { type Position, positionFromFen, startPosition } from './position'
import { parseTypedMove } from './typed'

function open(fen: string): Position {
  const result = positionFromFen(fen)
  if (!result.ok) throw new Error(`FEN de teste inválido: ${fen}`)
  return result.pos
}

function uci(input: string, pos: Position): string {
  const result = parseTypedMove(input, pos)
  return result.ok ? result.move.uci : result.reason
}

describe('parseTypedMove: o lance digitado', () => {
  it('UI-05 lê o lance com letras PT-BR, com letras inglesas e em coordenadas', () => {
    const pos = startPosition()
    expect(uci('Cf3', pos)).toBe('g1f3')
    expect(uci('Nf3', pos)).toBe('g1f3')
    expect(uci('g1f3', pos)).toBe('g1f3')
    expect(uci('g1-f3', pos)).toBe('g1f3')
    expect(uci('e4', pos)).toBe('e2e4')
  })

  it('UI-05 aceita minúsculas, espaços e os sinais de xeque', () => {
    const pos = startPosition()
    expect(uci('cf3', pos)).toBe('g1f3')
    expect(uci('  Cf3 ', pos)).toBe('g1f3')
    expect(uci('nf3', pos)).toBe('g1f3')
    expect(uci('G1F3', pos)).toBe('g1f3')
    const check = open('4k3/8/8/8/8/8/8/R3K3 w - - 0 1')
    expect(uci('Ta8+', check)).toBe('a1a8')
  })

  it('UI-05 na colisão da letra R tenta primeiro o Rei (PT-BR) e depois a Torre (Rook)', () => {
    // rei em e1 e torre em a1: os dois chegam a d1, vale o Rei
    expect(uci('Rd1', open('4k3/8/8/8/8/8/8/R3K3 w - - 0 1'))).toBe('e1d1')
    // rei em g1 não chega a d1: vale a Torre
    expect(uci('Rd1', open('4k3/8/8/8/8/8/8/R5K1 w - - 0 1'))).toBe('a1d1')
    // em PT-BR a torre é T
    expect(uci('Td1', open('4k3/8/8/8/8/8/8/R3K3 w - - 0 1'))).toBe('a1d1')
    expect(uci('Kd1', open('4k3/8/8/8/8/8/8/R3K3 w - - 0 1'))).toBe('e1d1')
  })

  it('UI-05 lê captura, promoção e roque', () => {
    expect(uci('exd5', open('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1'))).toBe('e4d5')
    expect(uci('ed5', open('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1'))).toBe('e4d5')
    const promotion = open('8/4P1k1/8/8/8/8/8/4K3 w - - 0 1')
    expect(uci('e8=D', promotion)).toBe('e7e8q')
    expect(uci('e8=Q', promotion)).toBe('e7e8q')
    expect(uci('e8C', promotion)).toBe('e7e8n')
    expect(uci('e7e8q', promotion)).toBe('e7e8q')
    expect(uci('e7e8d', promotion)).toBe('e7e8q')
    const castles = open('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1')
    expect(uci('O-O', castles)).toBe('e1g1')
    expect(uci('0-0', castles)).toBe('e1g1')
    expect(uci('o-o-o', castles)).toBe('e1c1')
    expect(uci('Dxh5', open('4k3/8/8/7p/8/8/8/3QK3 w - - 0 1'))).toBe('d1h5')
  })

  it('UI-05 com minúscula ambígua, o peão que captura vem antes da peça de mesma letra', () => {
    // bispo em f1 e peão em b3 podem ir a c4: "bc4" é o peão, "Bc4" é o bispo
    const pos = open('4k3/8/8/8/2p5/1P6/8/4KB2 w - - 0 1')
    expect(uci('bc4', pos)).toBe('b3c4')
    expect(uci('Bc4', pos)).toBe('f1c4')
    // sem peão que capture, a minúscula serve para o bispo
    expect(uci('bc4', open('4k3/8/8/8/8/8/8/4KB2 w - - 0 1'))).toBe('f1c4')
  })

  it('UI-05 pede a casa de origem quando duas peças iguais chegam ao mesmo destino', () => {
    const pos = open('4k3/8/8/8/8/5N2/8/1N2K3 w - - 0 1')
    expect(parseTypedMove('Cd2', pos)).toEqual({ ok: false, reason: 'unreadable' })
    expect(uci('Cbd2', pos)).toBe('b1d2')
    expect(uci('Cfd2', pos)).toBe('f3d2')
    expect(uci('C1d2', pos)).toBe('b1d2')
  })

  it('UI-05 diz que o lance é ilegal quando a escrita vale mas a posição não permite', () => {
    const pos = startPosition()
    expect(parseTypedMove('Cf6', pos)).toEqual({ ok: false, reason: 'illegal' })
    expect(parseTypedMove('e2e5', pos)).toEqual({ ok: false, reason: 'illegal' })
    expect(parseTypedMove('O-O', pos)).toEqual({ ok: false, reason: 'illegal' })
  })

  it('UI-05 diz que não entendeu quando o texto não é um lance', () => {
    const pos = startPosition()
    for (const input of ['', '   ', 'cavalo', 'Cz9', 'e9', '12345', 'f3f', 'Cavalo f3']) {
      expect(parseTypedMove(input, pos), input).toMatchObject({ ok: false })
    }
    expect(parseTypedMove('cavalo', pos)).toEqual({ ok: false, reason: 'unreadable' })
    expect(parseTypedMove('', pos)).toEqual({ ok: false, reason: 'unreadable' })
    expect(parseTypedMove('Cz9', pos)).toEqual({ ok: false, reason: 'unreadable' })
  })

  it('UI-05 ler o lance não muda a posição', () => {
    const pos = startPosition()
    const fen = pos.fen
    parseTypedMove('Cf3', pos)
    expect(pos.fen).toBe(fen)
  })
})
