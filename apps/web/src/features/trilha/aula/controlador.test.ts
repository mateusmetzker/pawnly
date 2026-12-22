import type { Fala } from '@pawnly/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ControladorDaAula, type Meios, type Tocador } from './controlador'

const semVoz: Meios = { carregar: async () => null, falarNoAparelho: () => null }
const explica: Fala = {
  texto: 'O peão está em e2.',
  voz: '000000000001',
  cenas: [
    { em: 'peão', casas: ['e2'], aponta: 'e2', pip: 'g3' },
    { em: 'e2', mover: 'e2e4', aponta: 'e4' },
  ],
}
const vez: Fala = { texto: 'Sua vez.', voz: '000000000002', cenas: [{ em: 'Sua', casas: ['e2'] }] }

async function passar(ms: number) {
  await vi.advanceTimersByTimeAsync(ms)
}

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('aula animada', () => {
  it('AUL-08 sem áudio nem voz do aparelho, a legenda anda e as cenas acendem no tempo da palavra', async () => {
    const aula = new ControladorDaAula(semVoz)
    aula.dizer([explica, vez])
    await passar(100)
    expect(aula.ler()).toMatchObject({ modo: 'legenda', falando: true, ditas: 0 })
    await passar(500)
    expect(aula.ler().desenho.casas).toEqual(['e2'])
    expect(aula.ler()).toMatchObject({ pip: 'g3', aponta: 'e2' })
    await passar(1800)
    expect(aula.ler().desenho.mover).toBe('e2e4')
    await passar(4000)
    expect(aula.ler()).toMatchObject({ falando: false, fala: vez })
    expect(aula.ler().ditas).toBe(2)
  })

  it('AB-43 um áudio que o sistema pausou não prende a aula: passa para a fala seguinte', async () => {
    const tocador: Tocador = { play: async () => {}, pause: vi.fn(), currentTime: 0.2, onended: null }
    const aula = new ControladorDaAula({ ...semVoz, carregar: async () => ({ audio: tocador, marcas: [] }) })
    aula.dizer([explica, vez])
    await passar(3000)
    expect(aula.ler()).toMatchObject({ fala: explica, falando: true })
    await passar(2000)
    expect(aula.ler().fala).toBe(vez)
  })

  it('AUL-09 pausar para o relógio, continuar retoma, pular passa para a fala seguinte', async () => {
    const aula = new ControladorDaAula(semVoz)
    aula.dizer([explica, vez])
    await passar(600)
    aula.pausar()
    const ditas = aula.ler().ditas
    await passar(5000)
    expect(aula.ler()).toMatchObject({ pausado: true, ditas })
    aula.pausar()
    aula.pular()
    await passar(100)
    expect(aula.ler()).toMatchObject({ fala: vez, pausado: false, falando: true })
  })

  it('AUL-10 quando a pessoa vai jogar o Pip se cala e o tabuleiro fica limpo', async () => {
    const aula = new ControladorDaAula(semVoz)
    aula.dizer([explica, vez])
    await passar(600)
    aula.calar()
    await passar(10_000)
    expect(aula.ler()).toMatchObject({ falando: false, desenho: { casas: [], mover: null }, aponta: null })
  })

  it('AUL-11 com o áudio, o relógio é o do tocador e o fim dele encerra a fala', async () => {
    const tocador: Tocador = { play: async () => {}, pause: vi.fn(), currentTime: 0, onended: null }
    const aula = new ControladorDaAula({
      ...semVoz,
      carregar: async () => ({ audio: tocador, marcas: [[500, 900, 2]] }),
    })
    aula.dizer([vez])
    await passar(100)
    expect(aula.ler()).toMatchObject({ modo: 'audio', ditas: 0 })
    tocador.currentTime = 5
    await passar(100)
    expect(aula.ler().ditas).toBe(2)
    tocador.onended?.()
    expect(aula.ler().falando).toBe(false)
  })

  it('AUL-12 sem o arquivo, fala com a voz do aparelho; no mudo, só a legenda, e a escolha fica guardada', async () => {
    const calar = vi.fn()
    const falar = vi.fn(() => calar)
    const aula = new ControladorDaAula({ ...semVoz, falarNoAparelho: falar })
    aula.dizer([vez])
    await passar(100)
    expect(aula.ler().modo).toBe('aparelho')
    aula.alternarMudo()
    await passar(100)
    expect(calar).toHaveBeenCalled()
    expect(aula.ler()).toMatchObject({ mudo: true, modo: 'legenda' })
    expect(falar).toHaveBeenCalledTimes(1)
    expect(new ControladorDaAula(semVoz).ler().mudo).toBe(true)
  })

  it('AUL-13 se o navegador não deixa tocar sem um toque, a legenda segue e fica o convite para ouvir', async () => {
    const tocador: Tocador = {
      play: () => Promise.reject(new Error('NotAllowedError')),
      pause: () => {},
      currentTime: 0,
      onended: null,
    }
    const aula = new ControladorDaAula({ ...semVoz, carregar: async () => ({ audio: tocador, marcas: [] }) })
    aula.dizer([vez])
    await passar(200)
    expect(aula.ler()).toMatchObject({ bloqueado: true, modo: 'legenda' })
    await passar(3000)
    expect(aula.ler()).toMatchObject({ falando: false, ditas: 2 })
  })
})
