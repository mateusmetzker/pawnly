import type { AulaPasso, Lesson } from '@pawnly/core'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useSettings } from '../../../lib/settings'
import { ControladorDaAula, type Meios } from './controlador'
import { guardarParaSemRede, meiosDoNavegador } from './meios'

const falasDe = (aula: AulaPasso) => [
  ...aula.explica,
  aula.vez,
  aula.dica,
  aula.acerto,
  ...(aula.porque ? [aula.porque] : []),
]

/** A aula do passo na tela: ao chegar num passo o Pip explica, demonstra e passa a vez. */
export function useAula(lesson: Lesson, passo: number, meios: Meios = meiosDoNavegador) {
  const [controlador] = useState(() => new ControladorDaAula(meios))
  const estado = useSyncExternalStore(controlador.assinar, controlador.ler)
  const aula = lesson.steps[passo]?.aula

  const { voiceRate } = useSettings()

  useEffect(() => () => controlador.desligar(), [controlador])
  useEffect(() => controlador.velocidade(voiceRate), [controlador, voiceRate])
  useEffect(() => {
    guardarParaSemRede(lesson.steps.flatMap((s) => (s.aula ? falasDe(s.aula).map((f) => f.voz) : [])))
  }, [lesson])
  useEffect(() => {
    if (aula) controlador.depois([...aula.explica, aula.vez])
  }, [aula, controlador])

  return { aula, controlador, estado }
}

export type Aula = ReturnType<typeof useAula>
