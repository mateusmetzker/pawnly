/**
 * Os colegas do Pip, um por peça (viewBox 120x132, MIT), e o que o Pip ganha em cada fase. Mesmas
 * classes do Pip: `pb` corpo, `pv` latão, `pf` preenchimento do contorno, `pfs` traço.
 */
import type { ReactNode } from 'react'
import { useShowPip } from './Pip'
import { PIP_BODY, PIP_FACES } from './shapes'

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
      {PIP_BODY}
      {PIP_FACES.feliz}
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
    <svg className={className ? `pip ${className}` : 'pip'} viewBox="0 0 120 132" aria-hidden="true" focusable="false">
      {SHAPES[piece]}
    </svg>
  )
}

/** O que o Pip veste em cada fase, na ordem de `PIP_STAGES`. A capa vai atrás do corpo. */
export const STAGE_BEHIND: readonly ReactNode[] = [
  null,
  null,
  null,
  null,
  <path key="capa" className="pv pvs" d="M40 62L8 118h22l18-52zM80 62l32 56H90L72 66z" />,
  null,
]
export const STAGE_FRONT: readonly ReactNode[] = [
  null,
  <path key="cachecol" className="pv pvs" d="M38 58h44v11H38zM66 66l12 26-11 4-9-27z" />,
  <g key="oculos">
    <circle className="pfs" cx="50" cy="33" r="9" />
    <circle className="pfs" cx="70" cy="33" r="9" />
    <path className="pfs" d="M59 33h2" />
  </g>,
  <g key="chapeu">
    <path className="pf" d="M40 16h40v6H40zM46 16l3-20h22l3 20z" />
    <path className="pv" d="M47 9h26v5H47z" />
  </g>,
  null,
  <path key="dama" className="pv pvs" d="M38 20l-6-28 16 14 12-20 12 20 16-14-6 28z" />,
]
