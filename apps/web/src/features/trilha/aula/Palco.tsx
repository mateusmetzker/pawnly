import type { CSSProperties } from 'react'
import { type Orientation, parseFen, placeOf, type Square, squareAt } from '../../../ui/Board/fen'
import { PieceShape } from '../../../ui/Board/pieces'
import { useShowPip } from '../../../ui/Pip/Pip'
import type { EstadoDaAula } from './controlador'

/** Largura do Pip em unidades do tabuleiro (casa = 10). */
const LARGURA = 15
const ESCALA = LARGURA / 120

/** Vizinhas da casa apontada, das que menos tapam à que mais tapa (colunas e linhas na tela). */
const AO_LADO = [
  [-1, 0],
  [1, 0],
  [-1, 1],
  [1, 1],
  [0, 1],
  [-2, 0],
  [2, 0],
] as const

/** Para onde o Pip anda para mostrar uma casa (CLB-05): uma vizinha livre; sem vaga, fica onde está. */
export function pertoDe(
  alvo: string | null,
  fen: string,
  orientacao: Orientation,
  acesas: readonly string[],
): string | null {
  if (!alvo) return null
  const { col, row } = placeOf(alvo as Square, orientacao)
  const pecas = parseFen(fen).pieces
  for (const [dc, dr] of AO_LADO) {
    const c = col + dc
    const r = row + dr
    if (c < 0 || c > 7 || r < 0 || r > 7) continue
    const casa = squareAt(c, r, orientacao)
    if (!pecas.has(casa) && !acesas.includes(casa)) return casa
  }
  return null
}

interface PalcoProps {
  estado: EstadoDaAula
  fen: string
  orientacao: Orientation
}

/** O que a aula desenha por cima do tabuleiro: casas acesas, setas, a demonstração e o Pip. */
export function Palco({ estado, fen, orientacao }: PalcoProps) {
  const mostraPip = useShowPip()
  const { desenho } = estado
  const canto = (casa: string) => {
    const { col, row } = placeOf(casa as Square, orientacao)
    return { x: col * 10, y: row * 10 }
  }
  const meio = (casa: string) => {
    const { x, y } = canto(casa)
    return { x: x + 5, y: y + 5 }
  }

  const seta = (lance: string) => {
    const a = meio(lance.slice(0, 2))
    const b = meio(lance.slice(2, 4))
    const tamanho = Math.hypot(b.x - a.x, b.y - a.y)
    const ux = (b.x - a.x) / tamanho
    const uy = (b.y - a.y) / tamanho
    const t = { x: b.x - ux * 2.5, y: b.y - uy * 2.5 }
    return `M${a.x} ${a.y}L${t.x} ${t.y}M${t.x - ux * 3 - uy * 2.4} ${t.y - uy * 3 + ux * 2.4}L${t.x} ${t.y}L${t.x - ux * 3 + uy * 2.4} ${t.y - uy * 3 - ux * 2.4}`
  }

  const fantasma = () => {
    if (!desenho.mover) return null
    const de = desenho.mover.slice(0, 2)
    const peca = parseFen(fen).pieces.get(de as Square)
    if (!peca) return null
    const a = canto(de)
    const b = canto(desenho.mover.slice(2, 4))
    const vira = desenho.vira?.[2]?.toLowerCase()
    const estilo = { '--dx': `${a.x - b.x}px`, '--dy': `${a.y - b.y}px` } as CSSProperties
    return (
      <g key={desenho.mover} transform={`translate(${b.x} ${b.y})`}>
        <g className={`aula-fantasma ${peca.color === 'w' ? 'pcw' : 'pcb'}`} style={estilo}>
          <svg width="10" height="10" viewBox="0 0 40 40" aria-hidden="true">
            <PieceShape type={(vira as typeof peca.type | undefined) ?? peca.type} color={peca.color} />
          </svg>
        </g>
      </g>
    )
  }

  const onde = canto(pertoDe(estado.aponta, fen, orientacao, desenho.casas) ?? estado.pip)
  const pip = { x: onde.x + 5 - LARGURA / 2, y: onde.y + 9.5 - 124 * ESCALA }
  const braco = () => {
    if (!estado.aponta) return { ombro: 76, angulo: estado.humor === 'aceno' ? -50 : 0 }
    const alvo = meio(estado.aponta)
    const ombro = alvo.x < onde.x + 5 ? 44 : 76
    const sx = pip.x + ombro * ESCALA
    const sy = onde.y + 9.5 - 44 * ESCALA
    return { ombro, angulo: (Math.atan2(alvo.y - sy, alvo.x - sx) * 180) / Math.PI }
  }
  const { ombro, angulo } = braco()
  const estadoDoPip = [
    'aula-pipw',
    estado.falando && !estado.pausado && 'falando',
    estado.aponta && 'aponta',
    estado.pausado && 'pausado',
    estado.humor,
  ]

  return (
    <svg className="aula-palco" viewBox="0 0 80 80" aria-hidden="true">
      {desenho.casas.map((casa) => (
        <rect
          key={casa}
          className={desenho.proibidos.includes(casa) ? 'aula-casa nao' : 'aula-casa'}
          data-casa={casa}
          x={canto(casa).x}
          y={canto(casa).y}
          width="10"
          height="10"
        />
      ))}
      {fantasma()}
      {desenho.setas.map((lance) => (
        <path key={lance} className="aula-seta" data-seta={lance} pathLength={1} d={seta(lance)} />
      ))}
      {desenho.proibidos.map((casa) => (
        <path
          key={casa}
          className="aula-nao"
          pathLength={1}
          d={`M${meio(casa).x - 3} ${meio(casa).y - 3}l6 6m0-6l-6 6`}
        />
      ))}
      {desenho.nome ? (
        <g
          className="aula-nome"
          transform={`translate(${canto(desenho.nome).x + 1} ${canto(desenho.nome).y < 10 ? 10.5 : canto(desenho.nome).y - 5.5})`}
        >
          <rect width="8" height="5" rx="1.4" />
          <text x="4" y="2.7">
            {desenho.nome}
          </text>
        </g>
      ) : null}
      {mostraPip ? (
        <g className={estadoDoPip.filter(Boolean).join(' ')} style={{ transform: `translate(${pip.x}px,${pip.y}px)` }}>
          <g transform={`scale(${ESCALA})`}>
            <g className="aula-pip">
              <ellipse className="sombra" cx="60" cy="126" rx="42" ry="5" />
              <g className="corpo">
                <path className="t" d="M46 60h28c0 18 8 32 18 48H28c10-16 18-30 18-48z" />
                <rect className="t" x="21" y="106" width="78" height="18" rx="9" />
                <g className="cabeca">
                  <circle className="t" cx="60" cy="35" r="24" />
                  <path className="l sob e" d="M45 22q5-4 11-1" />
                  <path className="l sob d" d="M64 21q6-3 11 1" />
                  <g className="olhos">
                    <circle className="ink" cx="51" cy="31" r="3.8" />
                    <circle className="ink" cx="69" cy="31" r="3.8" />
                  </g>
                  <ellipse
                    className="ink boca"
                    cx="60"
                    cy="45"
                    rx="6.5"
                    ry="1.4"
                    style={{ transform: `scaleY(${1 + estado.boca * 4.5}) scaleX(${1 - estado.boca * 0.25})` }}
                  />
                </g>
                <rect className="t col" x="33" y="57" width="54" height="11" rx="5.5" />
                <path className="t coroa" d="M43 15L46 0l7 8 7-10 7 10 7-8 3 15z" />
              </g>
              <g className="braco" transform={`translate(${ombro} 80)`}>
                <g className="giro" style={{ transform: `rotate(${angulo}deg)` }}>
                  <path className="l" d="M0 0Q18-8 34 0" />
                  <circle className="t" cx="39" cy="0" r="8" />
                  <path className="l" d="M45-2h11" />
                </g>
              </g>
            </g>
          </g>
        </g>
      ) : null}
    </svg>
  )
}
