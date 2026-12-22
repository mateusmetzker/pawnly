import { AULA_LIMITS, type Fala, positionFromFen, tryUci } from '@pawnly/core'
import { describe, expect, it } from 'vitest'
import { chaveDaFala, VOZES, vozDaChave } from '../scripts/voz'
import { loadContent } from './load'

const content = loadContent()
const licoes = Object.values(content.lessons)
const passos = licoes.flatMap((licao) => licao.steps.map((passo, i) => ({ onde: `${licao.id} passo ${i + 1}`, passo })))
const falasDe = (aula: NonNullable<(typeof passos)[number]['passo']['aula']>): Fala[] => [
  ...aula.explica,
  aula.vez,
  aula.dica,
  aula.acerto,
  ...(aula.porque ? [aula.porque] : []),
]

describe('aulas animadas', () => {
  it('AUL-01 as 36 lições têm aula em todos os passos', () => {
    expect(licoes).toHaveLength(36)
    expect(passos.filter(({ passo }) => !passo.aula).map(({ onde }) => onde)).toEqual([])
  })

  it('AUL-02 toda cena começa num trecho que existe na fala, e o áudio é o daquele texto e voz', () => {
    for (const { onde, passo } of passos) {
      if (!passo.aula) continue
      for (const fala of falasDe(passo.aula)) {
        expect(fala.voz, onde).toBe(chaveDaFala(fala.texto, vozDaChave(fala.voz, fala.texto)))
        expect(fala.texto.length, onde).toBeLessThanOrEqual(AULA_LIMITS.texto)
        for (const cena of fala.cenas) expect(fala.texto, `${onde}: ${cena.em}`).toContain(cena.em)
      }
    }
  })

  it('AB-39 o Pip fala a vez, a dica, o acerto e o porquê; a explicação é da voz das aulas', () => {
    expect(VOZES.pip.id).not.toBe(VOZES.aulas.id)
    for (const { onde, passo } of passos) {
      const aula = passo.aula
      if (!aula) continue
      for (const fala of aula.explica) expect(fala.voz, onde).toBe(chaveDaFala(fala.texto, VOZES.aulas))
      for (const fala of [aula.vez, aula.dica, aula.acerto, ...(aula.porque ? [aula.porque] : [])]) {
        expect(fala.voz, onde).toBe(chaveDaFala(fala.texto, VOZES.pip))
        expect(vozDaChave(fala.voz, fala.texto), onde).toBe(VOZES.pip)
      }
    }
  })

  it('AUL-03 todo lance demonstrado ou apontado numa seta de dica é legal na posição do passo', () => {
    let demonstrados = 0
    for (const { onde, passo } of passos) {
      const aberta = positionFromFen(passo.fen)
      if (!passo.aula || !aberta.ok) continue
      for (const cena of passo.aula.explica.flatMap((fala) => fala.cenas)) {
        if (!cena.mover) continue
        demonstrados++
        const lance = passo.expected.find((uci) => uci.startsWith(cena.mover as string)) ?? cena.mover
        expect(tryUci(aberta.pos, lance).ok, `${onde}: ${cena.mover}`).toBe(true)
      }
      for (const cena of passo.aula.dica.cenas) {
        if (cena.seta) expect(passo.expected.join(' '), onde).toContain(cena.seta)
      }
    }
    expect(demonstrados).toBeGreaterThan(30)
  })

  it('AUL-04 a dica e o acerto falados são os do passo, fora da lição feita à mão', () => {
    for (const { onde, passo } of passos) {
      if (!passo.aula || onde.startsWith('o-peao ')) continue
      expect(passo.aula.dica.texto, onde).toBe(passo.hint)
      expect(passo.aula.acerto.texto, onde).toBe(passo.success)
    }
  })

  it('CLB-05 todo passo responde a "por quê?", com a seta num lance que vale', () => {
    for (const { onde, passo } of passos) {
      const porque = passo.aula?.porque
      expect(porque, onde).toBeDefined()
      const seta = porque?.cenas[0]?.seta as string
      expect(
        passo.expected.some((uci) => uci.startsWith(seta)),
        onde,
      ).toBe(true)
    }
  })
})
