/**
 * Os colegas do Pip, um por peça, em pelúcia como ele (camadas `colega-*` no mesmo quadro), e o
 * que o Pip ganha em cada fase. O `p` é o Pip.
 */
import type { ReactNode } from 'react'
import { faceOf, layer } from './art'
import { useShowPip } from './Pip'

export type CharacterPiece = 'p' | 'n' | 'b' | 'r' | 'q' | 'k'

const SHAPES: Record<CharacterPiece, ReactNode> = {
  p: (
    <>
      {layer('base')}
      {faceOf('feliz')}
    </>
  ),
  n: layer('colega-n'),
  b: layer('colega-b'),
  r: layer('colega-r'),
  q: layer('colega-q'),
  k: layer('colega-k'),
}

export function Character({ piece, className }: { piece: CharacterPiece; className?: string }) {
  if (!useShowPip()) return null
  return (
    <svg
      className={className ? `pip ${className}` : 'pip'}
      viewBox="0 -24 120 156"
      aria-hidden="true"
      focusable="false"
    >
      {SHAPES[piece]}
    </svg>
  )
}

/** O que o Pip veste em cada fase, na ordem de `PIP_STAGES`. A capa vai atrás do corpo. */
export const STAGE_BEHIND: readonly ReactNode[] = [null, null, null, null, layer('fase-capa-atras'), null]
export const STAGE_FRONT: readonly ReactNode[] = [
  null,
  layer('fase-cachecol'),
  layer('fase-oculos'),
  layer('fase-chapeu'),
  null,
  layer('fase-dama'),
]
