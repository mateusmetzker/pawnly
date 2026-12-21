import { describe, expect, it } from 'vitest'
import { BLOCK_MS, emptyThrottle, FAILURE_WINDOW_MS, loginGate, registerFailure, type Throttle } from './throttle'

const MINUTE = 60_000
const START = Date.parse('2026-12-20T15:00:00.000Z')

/** Registra `count` falhas, uma a cada `stepMs`, a partir de `from`. Devolve o estado e o instante da última. */
function fail(throttle: Throttle, count: number, from: number, stepMs = 1000): { throttle: Throttle; last: number } {
  let state = throttle
  let at = from
  for (let i = 0; i < count; i++) {
    at = from + i * stepMs
    state = registerFailure(state, at)
  }
  return { throttle: state, last: at }
}

describe('bloqueio de tentativas de login', () => {
  it('AUTH-07 quem nunca errou pode tentar', () => {
    expect(loginGate(emptyThrottle(), START)).toEqual({ allowed: true })
  })

  it('AUTH-07 dez falhas em 15 minutos ainda não bloqueiam', () => {
    const { throttle, last } = fail(emptyThrottle(), 10, START)
    expect(loginGate(throttle, last + 1)).toEqual({ allowed: true })
    expect(throttle.blockedUntil).toBeNull()
  })

  it('AUTH-07 a 11ª falha em 15 minutos bloqueia por 15 minutos', () => {
    const { throttle, last } = fail(emptyThrottle(), 11, START)
    expect(throttle.blockedUntil).toBe(last + 15 * MINUTE)
    expect(loginGate(throttle, last + 1)).toEqual({ allowed: false, retryAfterSec: 900 })
    expect(loginGate(throttle, last + 5 * MINUTE)).toEqual({ allowed: false, retryAfterSec: 600 })
    expect(loginGate(throttle, last + 15 * MINUTE - 1)).toEqual({ allowed: false, retryAfterSec: 1 })
  })

  it('AUTH-07 passados os 15 minutos do bloqueio, a chave volta a poder tentar', () => {
    const { throttle, last } = fail(emptyThrottle(), 11, START)
    expect(loginGate(throttle, last + BLOCK_MS)).toEqual({ allowed: true })
  })

  it('AUTH-07 tentar durante o bloqueio não o estende', () => {
    const { throttle, last } = fail(emptyThrottle(), 11, START)
    const during = registerFailure(throttle, last + 10 * MINUTE)
    expect(during).toEqual(throttle)
    expect(loginGate(during, last + BLOCK_MS)).toEqual({ allowed: true })
  })

  it('AUTH-07 falha com mais de 15 minutos sai da conta: 11 falhas espalhadas não bloqueiam', () => {
    // dez falhas agora e a 11ª depois de a janela das primeiras ter passado
    const first = fail(emptyThrottle(), 10, START)
    const later = registerFailure(first.throttle, first.last + FAILURE_WINDOW_MS)
    expect(later.blockedUntil).toBeNull()
    expect(loginGate(later, first.last + FAILURE_WINDOW_MS + 1)).toEqual({ allowed: true })
  })

  it('AUTH-07 a janela desliza: só as falhas dos últimos 15 minutos contam para o bloqueio', () => {
    // 5 falhas no minuto 0, 5 no minuto 10 e 1 no minuto 14: são 11 em 15 minutos
    let state = fail(emptyThrottle(), 5, START).throttle
    state = fail(state, 5, START + 10 * MINUTE).throttle
    const eleventh = registerFailure(state, START + 14 * MINUTE)
    expect(loginGate(eleventh, START + 14 * MINUTE + 1).allowed).toBe(false)

    // as mesmas 5 + 5, mas a 11ª no minuto 16: as 5 primeiras já saíram da janela
    const outside = registerFailure(state, START + 16 * MINUTE)
    expect(loginGate(outside, START + 16 * MINUTE + 1)).toEqual({ allowed: true })
  })

  it('AUTH-07 depois de um bloqueio a contagem recomeça do zero', () => {
    const blocked = fail(emptyThrottle(), 11, START)
    const after = blocked.last + BLOCK_MS
    const again = fail(blocked.throttle, 10, after)
    expect(loginGate(again.throttle, again.last + 1)).toEqual({ allowed: true })
    const eleventh = registerFailure(again.throttle, again.last + 1000)
    expect(loginGate(eleventh, again.last + 2000).allowed).toBe(false)
  })

  it('AUTH-07 falhas quase simultâneas que chegam fora de ordem contam todas', () => {
    // onze pedidos ao mesmo tempo: o que saiu por último pode ser registrado primeiro
    let state = emptyThrottle()
    for (let i = 10; i >= 0; i--) state = registerFailure(state, START + i * 3)
    expect(loginGate(state, START + 100).allowed).toBe(false)
  })

  it('AUTH-07 registrar uma falha não altera o estado recebido', () => {
    const before = emptyThrottle()
    registerFailure(before, START)
    expect(before).toEqual({ failures: [], blockedUntil: null })
  })
})
