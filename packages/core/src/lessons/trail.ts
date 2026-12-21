import type { Snapshot } from '../contract/snapshot'
import type { TrailShape } from './states'

/** Por que uma lição está bloqueada. */
export interface LockInfo {
  /** A lição que precisa ser concluída logo antes desta (LES-06). */
  requires: string
  /** A lição que a pessoa pode fazer agora, ou `null` se não há nenhuma. */
  goTo: string | null
  /** A lição que falta é a que a pessoa pode fazer agora: concluí-la libera esta. */
  direct: boolean
}

/**
 * O que dizer quando a pessoa toca numa lição bloqueada (LES-06): qual lição
 * vem antes e por onde continuar. `null` quando a lição não está bloqueada ou
 * não existe na trilha.
 */
export function lockInfo(lessons: Snapshot['lessons'], id: string): LockInfo | null {
  const item = Object.hasOwn(lessons.items, id) ? lessons.items[id] : undefined
  if (item?.state !== 'locked' || item.requires === null) return null
  return { requires: item.requires, goTo: lessons.next, direct: item.requires === lessons.next }
}

/** Os níveis da trilha em que a pessoa ainda não pode entrar: a primeira lição deles está bloqueada. */
export function lockedLevels(trail: TrailShape, lessons: Snapshot['lessons']): string[] {
  return trail.levels
    .filter((level) => {
      const first = level.lessons[0]
      return (
        first !== undefined && Object.hasOwn(lessons.items, first.id) && lessons.items[first.id]?.state === 'locked'
      )
    })
    .map((level) => level.id)
}

/** O título de um passo na lista "Nesta lição" cabe em uma linha do celular. */
export const STEP_TITLE_MAX = 40

/**
 * O título de um passo: a primeira frase da instrução, sem a pontuação do fim.
 * As lições abrem cada instrução com uma frase curta que dá nome ao passo
 * ("Salte em L. Leve o cavalo de g1 para f3...").
 */
export function stepTitle(instruction: string): string {
  const text = instruction.trim()
  const end = /[.!?:](\s|$)/.exec(text)
  return (end ? text.slice(0, end.index) : text).trim()
}
