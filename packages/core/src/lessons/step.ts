import type { LessonStep } from '../contract/content'

/**
 * Compara o lance jogado com o esperado do passo (LES-03, LES-04). Qualquer
 * lance diferente, legal ou não, é `other`: a peça volta e a dica aparece.
 */
export function checkStepMove(step: Pick<LessonStep, 'expected'>, uci: string): 'expected' | 'other' {
  return step.expected.includes(uci) ? 'expected' : 'other'
}

/**
 * O passo em que a lição abre (LES-07). Se a lição perdeu passos desde a
 * última visita, volta para o último que existe.
 */
export function resumeStep(totalSteps: number, savedStep: number): number {
  if (totalSteps <= 0) return 0
  return Math.max(0, Math.min(savedStep, totalSteps - 1))
}

/** Tempo entre o acerto e o próximo passo, em ms. LES-03 pede até 500. */
export const STEP_ADVANCE_MS = 350
