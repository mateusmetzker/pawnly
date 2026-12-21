import { describe, expect, it } from 'vitest'
import { positionFromFen } from '../chess/position'
import { consequenceOf } from './consequence'

const at = (fen: string) => {
  const opened = positionFromFen(fen)
  if (!opened.ok) throw new Error(fen)
  return opened.pos
}

describe('CLB-06 a consequência do lance errado sai das regras', () => {
  it('CLB-06 a peça que anda para uma casa atacada é capturada pela atacante mais barata', () => {
    const result = consequenceOf(at('4k3/8/3p4/8/8/5N2/8/4K3 w - - 0 1'), 'f3e5')
    expect(result).toMatchObject({ kind: 'captured', reply: { uci: 'd6e5' } })
  })

  it('CLB-06 mate em um do adversário vem antes de qualquer captura', () => {
    const result = consequenceOf(at('3r2k1/5ppp/8/8/8/8/R4PPP/6K1 w - - 0 1'), 'a2a7')
    expect(result).toMatchObject({ kind: 'mate', reply: { uci: 'd8d1' } })
  })

  it('CLB-06 lance sem resposta que ganhe algo é quieto, e lance fora das regras é ilegal', () => {
    expect(consequenceOf(at('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1'), 'e2e3').kind).toBe('quiet')
    expect(consequenceOf(at('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1'), 'e2e5')).toEqual({ kind: 'illegal' })
  })
})
