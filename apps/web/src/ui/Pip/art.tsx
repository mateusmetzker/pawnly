/**
 * Pip, o mascote do Pawnly (MIT): o peão de pelúcia, em camadas `webp` de `./img/`, geradas
 * no ElevenLabs e recortadas fora do repositório. O app Flutter usa as mesmas imagens (MAS-12). As cores vêm gravadas nelas, na
 * paleta do design system: o mesmo arquivo serve claro e noite.
 *
 * `pip-b` é o grupo que respira e `pip-e` os olhos que piscam.
 */
import type { ReactNode } from 'react'

export type PipMood = 'feliz' | 'pensando' | 'errou' | 'vitoria' | 'sono' | 'piscando'

export const PIP_MOODS: readonly PipMood[] = ['feliz', 'pensando', 'errou', 'vitoria', 'sono', 'piscando']

const FILES = import.meta.glob<string>('./img/*.webp', { eager: true, query: '?url', import: 'default' })

export function pipUrl(name: string): string {
  const url = FILES[`./img/${name}.webp`]
  if (url === undefined) throw new Error(`Pip sem a camada ${name}`)
  return url
}

/** Uma camada no quadro comum do Pip: 120 x 156, começando 24 acima do `viewBox` dos desenhos. */
export function layer(name: string): ReactNode {
  return <image key={name} data-layer={name} href={pipUrl(name)} x="0" y="-24" width="120" height="156" />
}

/** As expressões com olhos abertos têm uma camada de olhos à parte, que é a que pisca. */
const BLINKING: ReadonlySet<PipMood> = new Set(['feliz', 'pensando', 'errou'])

export function faceOf(mood: PipMood): ReactNode {
  return (
    <>
      {BLINKING.has(mood) ? <g className="pip-e">{layer(`olhos-${mood}`)}</g> : null}
      {layer(`rosto-${mood}`)}
    </>
  )
}
