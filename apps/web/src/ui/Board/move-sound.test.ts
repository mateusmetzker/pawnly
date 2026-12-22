import { positionFromFen, tryUci } from '@pawnly/core'
import { describe, expect, it } from 'vitest'
import { parseFen, type Square } from './fen'
import { moveSound } from './move-sound'

function sound(fen: string, uci: string) {
  const before = positionFromFen(fen)
  if (!before.ok) throw new Error(`FEN inválido: ${fen}`)
  const played = tryUci(before.pos, uci)
  if (!played.ok) throw new Error(`lance ilegal: ${uci}`)
  return moveSound(
    parseFen(fen).pieces,
    parseFen(played.pos.fen).pieces,
    uci.slice(0, 2) as Square,
    uci.slice(2, 4) as Square,
  )
}

describe('SOM-03 um som por lance: xeque > promoção > roque > captura > lance', () => {
  it.each([
    ['lance', '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', 'e2e4'],
    ['captura', '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'e4d5'],
    ['captura', '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'e5d6'],
    ['roque', '4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'e1g1'],
    ['roque', 'r3k3/8/8/8/8/8/8/4K3 b q - 0 1', 'e8c8'],
    ['promocao', '8/4P1k1/8/8/8/8/8/4K3 w - - 0 1', 'e7e8q'],
    // xeque vence a promoção, o roque e a captura
    ['xeque', 'k7/4P3/8/8/8/8/8/4K3 w - - 0 1', 'e7e8q'],
    ['xeque', '5k2/8/8/8/8/8/8/4K2R w K - 0 1', 'e1g1'],
    ['xeque', '4k3/8/8/8/8/8/3p4/R5K1 b - - 0 1', 'd2d1q'],
    ['xeque', '3rk3/8/8/8/8/8/8/3QK3 w - - 0 1', 'd1d8'],
    // de cavalo, de peão, de bispo e descoberto
    ['xeque', '4k3/8/8/3N4/8/8/8/4K3 w - - 0 1', 'd5f6'],
    ['xeque', '4k3/8/3P4/8/8/8/8/4K3 w - - 0 1', 'd6d7'],
    ['xeque', '4k3/8/8/8/8/8/8/4KB2 w - - 0 1', 'f1b5'],
    ['xeque', '4k3/8/8/8/4B3/8/8/K3R3 w - - 0 1', 'e4b1'],
    // a linha tapada não é xeque
    ['lance', '4k3/4p3/8/8/8/8/8/K6R w - - 0 1', 'h1e1'],
  ])('%s em %s (%s)', (expected, fen, uci) => {
    expect(sound(fen, uci)).toBe(expected)
  })

  it('posição que não veio do lance (voltar ou pular passo) toca o lance comum', () => {
    const start = parseFen('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1').pieces
    const later = parseFen('4k3/8/8/8/4P3/8/8/4K3 b - - 0 1').pieces
    expect(moveSound(later, start, 'd7', 'd5')).toBe('lance')
  })
})
