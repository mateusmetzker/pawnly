/**
 * Os colegas do Pip, um por peça (viewBox 120x132, MIT), e o que o Pip ganha em cada fase. Classes
 * dos colegas: `pb` corpo, `pv` latão, `pf` preenchimento do contorno, `pfs` traço. O `p` é o Pip.
 */
import type { ReactNode } from 'react'
import { faceOf, layer } from './art'
import { useShowPip } from './Pip'

export type CharacterPiece = 'p' | 'n' | 'b' | 'r' | 'q' | 'k'

const PE = (
  <>
    <path className="pb" d="M44 68h32c0 14 8 26 14 40H30c6-14 14-26 14-40z" />
    <rect className="pb" x="21" y="106" width="78" height="18" rx="9" />
  </>
)
const COLAR = <rect className="pv pvs" x="33" y="62" width="54" height="11" rx="5.5" />
const rosto = (y: number) => (
  <>
    <circle className="pf" cx="51" cy={y} r="3.6" />
    <circle className="pf" cx="69" cy={y} r="3.6" />
    <path className="pfs" d={`M51 ${y + 8}q9 8 18 0`} />
  </>
)

const SHAPES: Record<CharacterPiece, ReactNode> = {
  p: (
    <>
      {layer('base')}
      {faceOf('feliz')}
    </>
  ),
  n: (
    <>
      {PE}
      <path className="pb" d="M40 66c-2-18 6-26 4-32l-18 8c-6 2-10-6-4-12l22-20 4-9 10 9c20 4 30 26 20 56z" />
      {COLAR}
      <circle className="pf" cx="56" cy="30" r="3.8" />
      <path className="pfs" d="M30 39q7 3 12-1M72 22q10 10 9 26" />
    </>
  ),
  b: (
    <>
      {PE}
      <path className="pb" d="M60 6c20 12 30 30 22 46-4 8-12 12-22 12s-18-4-22-12C30 36 40 18 60 6z" />
      <circle className="pb" cx="60" cy="7" r="6" />
      <path className="pfs" d="M70 20L58 34" />
      {COLAR}
      {rosto(42)}
    </>
  ),
  r: (
    <>
      <path className="pb" d="M36 40h48l-4 30 8 38H32l8-38z" />
      <rect className="pb" x="21" y="106" width="78" height="18" rx="9" />
      <path className="pb" d="M28 14h14v10h11V14h14v10h11V14h14v28H28z" />
      {rosto(58)}
      <rect className="pv pvs" x="33" y="84" width="54" height="11" rx="5.5" />
    </>
  ),
  q: (
    <>
      {PE}
      <path className="pb" d="M30 20l14 18L60 10l16 28 14-18-8 46H38z" />
      <circle className="pv pvs" cx="30" cy="18" r="6" />
      <circle className="pv pvs" cx="60" cy="10" r="6" />
      <circle className="pv pvs" cx="90" cy="18" r="6" />
      {COLAR}
      {rosto(46)}
    </>
  ),
  k: (
    <>
      {PE}
      <path className="pfs" d="M60 4v24M50 13h20" />
      <path className="pb" d="M34 28h52l-6 38H40z" />
      {COLAR}
      <circle className="pf" cx="51" cy="42" r="3.6" />
      <circle className="pf" cx="69" cy="42" r="3.6" />
      <path className="pfs" d="M48 54q6-5 12 0 6-5 12 0" />
    </>
  ),
}

export function Character({ piece, className }: { piece: CharacterPiece; className?: string }) {
  if (!useShowPip()) return null
  return (
    <svg
      className={className ? `pip ${className}` : 'pip'}
      // O quadro do Pip passa 24 acima do dos colegas.
      viewBox={piece === 'p' ? '0 -24 120 156' : '0 0 120 132'}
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
