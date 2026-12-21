/** O desenho parado de uma posição, para o cartão de foco: sem toque, sem teclado, decorativo. */
import { parseFen, squareAt } from './Board/fen'
import { PieceShape } from './Board/pieces'

const CELLS = [0, 1, 2, 3, 4, 5, 6, 7] as const

export function MiniBoard({ fen, orientation = 'white' }: { fen: string; orientation?: 'white' | 'black' }) {
  const { pieces } = parseFen(fen)
  return (
    <div className="bwrap inset mini" aria-hidden="true">
      <svg className="board" viewBox="0 0 80 80" focusable="false">
        {CELLS.map((row) =>
          CELLS.map((col) => {
            const square = squareAt(col, row, orientation)
            const piece = pieces.get(square)
            return (
              <g key={square}>
                <rect
                  className={(col + row) % 2 === 0 ? 'sqL' : 'sqD'}
                  x={col * 10}
                  y={row * 10}
                  width="10"
                  height="10"
                />
                {piece ? (
                  <svg className="pc" x={col * 10} y={row * 10} width="10" height="10" viewBox="0 0 40 40">
                    <PieceShape type={piece.type} color={piece.color} />
                  </svg>
                ) : null}
              </g>
            )
          }),
        )}
      </svg>
    </div>
  )
}
