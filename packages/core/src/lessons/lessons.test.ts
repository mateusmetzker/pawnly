import { describe, expect, it } from 'vitest'
import { lessonStates } from './states'
import { checkStepMove, resumeStep, STEP_ADVANCE_MS } from './step'

const TRAIL = {
  levels: [
    { id: 'iniciante', lessons: [{ id: 'peao' }, { id: 'cavalo' }] },
    { id: 'intermediario', lessons: [{ id: 'garfo' }] },
  ],
}

describe('lessonStates', () => {
  it('LES-05 a primeira lição começa disponível e as outras bloqueadas, dizendo qual vem antes', () => {
    expect(lessonStates(TRAIL, {})).toEqual({
      peao: { state: 'available', step: 0, requires: null },
      cavalo: { state: 'locked', step: 0, requires: 'peao' },
      garfo: { state: 'locked', step: 0, requires: 'cavalo' },
    })
  })

  it('LES-05 concluir uma lição desbloqueia só a seguinte, inclusive a primeira do próximo nível', () => {
    expect(lessonStates(TRAIL, { peao: { step: 0, done: true } })).toMatchObject({
      peao: { state: 'done' },
      cavalo: { state: 'available', requires: null },
      garfo: { state: 'locked', requires: 'cavalo' },
    })
    expect(lessonStates(TRAIL, { peao: { step: 0, done: true }, cavalo: { step: 0, done: true } })).toMatchObject({
      garfo: { state: 'available', requires: null },
    })
  })

  it('LES-05 lição em andamento continua disponível e leva o passo salvo', () => {
    expect(lessonStates(TRAIL, { peao: { step: 2, done: false } }).peao).toEqual({
      state: 'available',
      step: 2,
      requires: null,
    })
  })

  it('LES-05 a ordem da saída é a ordem da trilha', () => {
    expect(Object.keys(lessonStates(TRAIL, { garfo: { step: 0, done: true } }))).toEqual(['peao', 'cavalo', 'garfo'])
  })
})

describe('checkStepMove', () => {
  const step = { expected: ['g1f3', 'e7e8q'] }

  it('LES-03 reconhece o lance esperado do passo', () => {
    expect(checkStepMove(step, 'g1f3')).toBe('expected')
    expect(checkStepMove(step, 'e7e8q')).toBe('expected')
  })

  it('LES-04 qualquer outro lance, legal ou não, não é o esperado', () => {
    expect(checkStepMove(step, 'g1h3')).toBe('other')
    expect(checkStepMove(step, 'e7e8n')).toBe('other')
    expect(checkStepMove(step, 'e7e8')).toBe('other')
    expect(checkStepMove(step, '')).toBe('other')
  })

  it('LES-03 o avanço para o próximo passo cabe nos 500 ms do critério', () => {
    expect(STEP_ADVANCE_MS).toBeLessThanOrEqual(500)
    expect(STEP_ADVANCE_MS).toBeGreaterThan(0)
  })
})

describe('resumeStep', () => {
  it('LES-03 abre no passo salvo e, se a lição encolheu, no último que existe', () => {
    expect(resumeStep(6, 0)).toBe(0)
    expect(resumeStep(6, 3)).toBe(3)
    expect(resumeStep(4, 9)).toBe(3)
    expect(resumeStep(0, 2)).toBe(0)
  })
})
