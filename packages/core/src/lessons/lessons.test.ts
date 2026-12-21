import { describe, expect, it } from 'vitest'
import type { ProgressState } from '../contract/progress'
import type { Snapshot } from '../contract/snapshot'
import { lessonStates } from './states'
import { checkStepMove, resumeStep, STEP_ADVANCE_MS } from './step'
import { lockedLevels, lockInfo, STEP_TITLE_MAX, stepTitle } from './trail'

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

/** A parte de lições do snapshot para um progresso na trilha de teste. */
function lessonsOf(progress: ProgressState['lessons']): Snapshot['lessons'] {
  const items = lessonStates(TRAIL, progress)
  const next = Object.keys(items).find((id) => items[id]?.state === 'available') ?? null
  return { done: 0, total: 3, next, levels: [], items }
}

describe('lockInfo', () => {
  it('LES-06 a lição bloqueada diz qual lição precisa ser concluída antes', () => {
    expect(lockInfo(lessonsOf({}), 'cavalo')).toEqual({ requires: 'peao', goTo: 'peao', direct: true })
  })

  it('LES-06 a lição que está mais longe pede a vizinha de trás e aponta a que a pessoa pode fazer agora', () => {
    expect(lockInfo(lessonsOf({}), 'garfo')).toEqual({ requires: 'cavalo', goTo: 'peao', direct: false })
    expect(lockInfo(lessonsOf({ peao: { step: 0, done: true } }), 'garfo')).toEqual({
      requires: 'cavalo',
      goTo: 'cavalo',
      direct: true,
    })
  })

  it('LES-06 lição disponível, concluída ou que não existe não tem bloqueio para explicar', () => {
    const lessons = lessonsOf({ peao: { step: 0, done: true } })
    expect(lockInfo(lessons, 'peao')).toBeNull()
    expect(lockInfo(lessons, 'cavalo')).toBeNull()
    expect(lockInfo(lessons, 'nao-existe')).toBeNull()
  })
})

describe('lockedLevels', () => {
  it('LES-01 um nível fica bloqueado enquanto a primeira lição dele estiver bloqueada', () => {
    expect(lockedLevels(TRAIL, lessonsOf({}))).toEqual(['intermediario'])
    expect(lockedLevels(TRAIL, lessonsOf({ peao: { step: 0, done: true } }))).toEqual(['intermediario'])
    expect(lockedLevels(TRAIL, lessonsOf({ peao: { step: 0, done: true }, cavalo: { step: 0, done: true } }))).toEqual(
      [],
    )
  })

  it('LES-01 nível sem lição não conta como bloqueado', () => {
    const trail = { levels: [...TRAIL.levels, { id: 'avancado', lessons: [] }] }
    expect(lockedLevels(trail, lessonsOf({}))).toEqual(['intermediario'])
  })
})

describe('stepTitle', () => {
  it('LES-02 o título do passo é a primeira frase da instrução, sem a pontuação do fim', () => {
    expect(stepTitle('Salte em L. Leve o cavalo de g1 para f3 e ataque o peão preto.')).toBe('Salte em L')
    expect(stepTitle('Xeque! O rei precisa sair.')).toBe('Xeque')
    expect(stepTitle('Atacada? Saia da linha. Leve a torre para d1.')).toBe('Atacada')
    expect(stepTitle('Primeira saída: fugir. Ande com o rei.')).toBe('Primeira saída')
    expect(stepTitle('  O garfo. Ataque duas peças.  ')).toBe('O garfo')
  })

  it('LES-02 instrução de uma frase só vira o título inteiro, e casa ou lance com ponto no meio não corta', () => {
    expect(stepTitle('Leve a torre de a1 para d1')).toBe('Leve a torre de a1 para d1')
    expect(stepTitle('Leve a torre para d1.')).toBe('Leve a torre para d1')
    expect(stepTitle('Jogue 1.e4 e ocupe o centro. Depois, desenvolva.')).toBe('Jogue 1.e4 e ocupe o centro')
    expect(STEP_TITLE_MAX).toBe(40)
  })
})
