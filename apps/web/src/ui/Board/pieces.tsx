import type { ReactNode } from 'react'
import type { PieceType } from './fen'

/**
 * Peças do tabuleiro (viewBox 40x40): desenho próprio do protótipo, MIT.
 * `cf` é forma com miolo e traço, `cl` só traço, `cdt` ponto. A cor vem da classe
 * `pcw` (brancas) ou `pcb` (pretas) em quem envolve o desenho.
 */
const BASE = <rect className="cf" x="8.5" y="31" width="23" height="4.6" rx="2.3" />

const SHAPES: Record<PieceType, ReactNode> = {
  p: (
    <>
      <path className="cf" d="M16.2 21h7.6c0 4.4 1.9 7.3 4.4 10.2H11.8c2.5-2.9 4.4-5.8 4.4-10.2z" />
      <rect className="cf" x="9" y="31" width="22" height="4.6" rx="2.3" />
      <circle className="cf" cx="20" cy="13.2" r="5.4" />
      <rect className="cf" x="13.4" y="18.2" width="13.2" height="3.4" rx="1.7" />
    </>
  ),
  r: (
    <>
      <path className="cf" d="M14.6 16h10.8l1.8 15.2H12.8z" />
      {BASE}
      <path
        className="cf"
        d="M11.5 5.5h3.6v2.8h3V5.5h3.8v2.8h3V5.5h3.6v8a1.6 1.6 0 0 1-1.6 1.6H13.1a1.6 1.6 0 0 1-1.6-1.6z"
      />
      <rect className="cf" x="11.8" y="14.8" width="16.4" height="3.4" rx="1.7" />
    </>
  ),
  b: (
    <>
      <path className="cf" d="M16 20h8c0 4.8 2 8 4.6 11.2H11.4C14 28 16 24.8 16 20z" />
      {BASE}
      <circle className="cf" cx="20" cy="4.4" r="1.8" />
      <path className="cf" d="M20 5.2c3.8 3.3 5.8 6 5.8 8.8a5.8 5.8 0 0 1-11.6 0c0-2.8 2-5.5 5.8-8.8z" />
      <path className="cl" d="M18.3 10.3l3.6 3.6" />
      <rect className="cf" x="13" y="17.6" width="14" height="3.4" rx="1.7" />
    </>
  ),
  n: (
    <>
      <path
        className="cf"
        d="M12.6 31.2c.2-6.2 3.4-8.6 5.2-12.2l-3.4 1.8-3.2.2-1.8-2.8 5.6-7 .2-4.4 3.2 2.6c6.4.8 10.6 5.8 10.6 12.6 0 3.4-.6 6.4-1.6 9.2z"
      />
      {BASE}
      <circle className="cdt" cx="16.4" cy="13" r="1.1" />
      <path className="cl" d="M24.2 13.5c1.4 1.8 2.2 4 2.2 6.6" />
    </>
  ),
  q: (
    <>
      <path className="cf" d="M15.6 19.5h8.8c0 5 2 8.4 4.6 11.7H11c2.6-3.3 4.6-6.7 4.6-11.7z" />
      {BASE}
      <path className="cf" d="M10 8.4l3.2 5 2.2-7.2 2.4 7 2.2-8 2.2 8 2.4-7 2.2 7.2 3.2-5-2 9.8H12z" />
      <circle className="cf" cx="10" cy="7.6" r="1.6" />
      <circle className="cf" cx="15.4" cy="5.4" r="1.6" />
      <circle className="cf" cx="20" cy="4.4" r="1.6" />
      <circle className="cf" cx="24.6" cy="5.4" r="1.6" />
      <circle className="cf" cx="30" cy="7.6" r="1.6" />
      <rect className="cf" x="12.4" y="17" width="15.2" height="3.4" rx="1.7" />
    </>
  ),
  k: (
    <>
      <path className="cf" d="M15.6 19.5h8.8c0 5 2 8.4 4.6 11.7H11c2.6-3.3 4.6-6.7 4.6-11.7z" />
      {BASE}
      <path className="cf" d="M18.9 1.8h2.2v2.4h2.4v2.2h-2.4v3.4h-2.2V6.4h-2.4V4.2h2.4z" />
      <path
        className="cf"
        d="M12.2 11.4c0-1 .8-1.7 1.8-1.5 4 .9 8 .9 12 0 1-.2 1.8.5 1.8 1.5 0 2.6-.8 5-2 7H14.2c-1.2-2-2-4.4-2-7z"
      />
      <rect className="cf" x="12.4" y="17" width="15.2" height="3.4" rx="1.7" />
    </>
  ),
}

/** Os traços de uma peça, para dentro de um `<svg viewBox="0 0 40 40">`. */
export function PieceShape({ type }: { type: PieceType }) {
  return SHAPES[type]
}
