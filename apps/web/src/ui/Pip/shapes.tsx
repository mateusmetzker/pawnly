import type { ReactNode } from 'react'

/**
 * Pip, o mascote do Pawnly (MIT): os traços das seis expressões, portados de `pip.svg`
 * (viewBox 120x132). Um teste confere que o desenho daqui é o mesmo do arquivo.
 *
 * Classes: `pb` corpo (Ink), `pf` rosto (cor do fundo), `pv` detalhe Volt, sempre preenchimento;
 * `pip-b` é o grupo que respira e `pip-e` os olhos que piscam.
 */
export type PipMood = 'feliz' | 'pensando' | 'errou' | 'vitoria' | 'sono' | 'piscando'

export const PIP_MOODS: readonly PipMood[] = ['feliz', 'pensando', 'errou', 'vitoria', 'sono', 'piscando']

/** Sombra no chão, fora do grupo que respira. */
export const PIP_SHADOW = <ellipse className="pip-sh" cx="80" cy="128.5" rx="38" ry="3" />

/** Silhueta do peão e o colarinho Volt: iguais nas seis expressões. */
export const PIP_BODY = (
  <>
    <path className="pb" d="M46 60h28c0 18 8 32 18 48H28c10-16 18-30 18-48z" />
    <rect className="pb" x="21" y="106" width="78" height="18" rx="9" />
    <circle className="pb" cx="60" cy="35" r="22" />
    <rect className="pv pvs" x="33" y="56" width="54" height="11" rx="5.5" />
  </>
)

const STAR = 'M0-8l2.5 5.5L8 0l-5.5 2.5L0 8l-2.5-5.5L-8 0l5.5-2.5z'

export const PIP_FACES: Record<PipMood, ReactNode> = {
  feliz: (
    <>
      <g className="pip-e">
        <circle className="pf" cx="51" cy="33" r="3.6" />
        <circle className="pf" cx="69" cy="33" r="3.6" />
      </g>
      <path className="pfs" d="M51 42q9 8 18 0" />
      <circle className="pv" cx="42" cy="41" r="3" />
      <circle className="pv" cx="78" cy="41" r="3" />
    </>
  ),
  pensando: (
    <>
      <g className="pip-e">
        <circle className="pf" cx="51" cy="33" r="4.6" />
        <circle className="pf" cx="69" cy="33" r="4.6" />
        <circle className="pb" cx="53" cy="31.2" r="2" />
        <circle className="pb" cx="71" cy="31.2" r="2" />
      </g>
      <path className="pfs" d="M64 23q6-4 12-1" />
      <path className="pfs" d="M55 44h10" />
      <circle className="pv pvs" cx="88" cy="24" r="2.3" strokeWidth="1.6" />
      <circle className="pv pvs" cx="96" cy="16" r="3.2" strokeWidth="1.6" />
      <circle className="pv pvs" cx="106" cy="7" r="4.4" strokeWidth="1.6" />
    </>
  ),
  errou: (
    <>
      <g className="pip-e">
        <circle className="pf" cx="51" cy="34" r="3.6" />
        <circle className="pf" cx="69" cy="34" r="3.6" />
      </g>
      <path className="pfs" d="M44 26l9-3M67 23l9 3" />
      <path className="pfs" d="M53 44q7 4 14-1" />
      <rect className="pv pvs" x="35" y="17" width="15" height="7" rx="3.5" transform="rotate(-28 42 20)" />
    </>
  ),
  vitoria: (
    <>
      <path className="pv pvs" d="M42 16L45 2l8 8 7-10 7 10 8-8 3 14z" />
      <path className="pfs" d="M45 37q6-8 12 0M63 37q6-8 12 0" />
      <path className="pf" d="M50 44q10 11 20 0z" />
      <circle className="pv" cx="41" cy="43" r="3" />
      <circle className="pv" cx="79" cy="43" r="3" />
      <path className="pv pvs" transform="translate(17 40)" d={STAR} />
      <path className="pv pvs" transform="translate(103 28) scale(.75)" d={STAR} />
    </>
  ),
  sono: (
    <>
      <path className="pv pvs" d="M41 22Q40 2 66 5Q58 12 80 22z" />
      <circle className="pv pvs" cx="68" cy="4.5" r="3.2" />
      <path className="pfs" d="M45 36q6 5 12 0M63 36q6 5 12 0" />
      <circle className="pf" cx="60" cy="46" r="2.4" />
      <path className="pzs" d="M86 30h8l-8 9h8" />
      <path className="pzs" d="M97 16h11l-11 12h11" />
    </>
  ),
  piscando: (
    <>
      <circle className="pf" cx="51" cy="33" r="3.6" />
      <path className="pfs" d="M63 34q6-6 12 0" />
      <path className="pfs" d="M51 42q9 8 18 0" />
      <circle className="pv" cx="42" cy="41" r="3" />
      <circle className="pv" cx="78" cy="41" r="3" />
    </>
  ),
}
