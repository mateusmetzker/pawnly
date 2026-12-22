import {
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { t } from '../../lib/i18n'
import { play } from '../../lib/sound'
import { cx } from '../cx'
import { isLightSquare, isSquare, type Orientation, type Piece, parseFen, placeOf, type Square, squareAt } from './fen'
import { moveSound } from './move-sound'
import { PieceShape } from './pieces'

export type PromotionPiece = 'q' | 'r' | 'b' | 'n'

/** A tentativa de lance que o tabuleiro emite. Quem decide se vale é quem chama. */
export interface MoveAttempt {
  from: Square
  to: Square
  promotion?: PromotionPiece
}

/** Um lance para destacar ou apontar: `'g1f3'` ou `{ from: 'g1', to: 'f3' }`. */
export type MoveRef = string | { from: Square; to: Square }

/** Casa de origem -> casas de destino legais, calculadas por quem chama (core). */
export type Dests = ReadonlyMap<Square, readonly Square[]> | Readonly<Record<Square, readonly Square[] | undefined>>

export interface BoardProps {
  /** A posição a desenhar. O tabuleiro só muda o desenho quando esta prop muda. */
  fen: string
  /** Quem fica embaixo. Padrão: `white`. */
  orientation?: Orientation
  /** Liga toque, arrasto e teclado. Padrão: desligado (tabuleiro só de leitura). */
  movable?: boolean
  /** Lances legais. Destino fora daqui nunca vira tentativa. */
  dests?: Dests
  /** Último lance: pinta as duas casas e, com movimento permitido, a peça desliza até o destino. */
  lastMove?: MoveRef | null
  /** A casa do rei que levou mate. */
  mated?: Square | null
  /** Casas a pintar de Volt (a casa de origem de uma dica, por exemplo). */
  highlights?: readonly Square[]
  /** Seta Volt de uma casa a outra (dica do motor). */
  arrow?: MoveRef | null
  /** Ponto Volt numa casa (dica de destino). */
  target?: Square | null
  /** Nome acessível do tabuleiro, já traduzido. */
  label?: string
  /** Frase do último lance (a de `describeMove`); vai para a região `aria-live="polite"`. */
  announcement?: string
  /** Tentativa de lance com destino em `dests`. O tabuleiro não aplica o lance. */
  onMoveAttempt?: (attempt: MoveAttempt) => void
  /** Gesto para uma casa fora de `dests`: a peça volta e nenhuma tentativa é emitida. */
  onIllegalAttempt?: (attempt: { from: Square; to: Square }) => void
  /** Mostra os destinos legais da peça escolhida. Padrão: ligado. */
  showDests?: boolean
  /** Mantém o tabuleiro dentro do recuo da tela no celular, em vez de ir de borda a borda (DA-13). */
  inset?: boolean
  className?: string
  /** Sem o som do lance: quem chama toca outro no lugar (o fim de jogo). */
  quiet?: boolean
  /** Desenho por cima das casas (a aula animada); não recebe toque. */
  overlay?: ReactNode
}

interface Press {
  sq: Square
  x: number
  y: number
  id: number
  dragging: boolean
}

const INDEXES = [0, 1, 2, 3, 4, 5, 6, 7] as const
const PROMOTIONS: readonly PromotionPiece[] = ['q', 'r', 'b', 'n']
/** Distância, em px, a partir da qual o toque vira arrasto. */
const DRAG_THRESHOLD = 6

function moveOf(ref: MoveRef | null | undefined): { from: Square; to: Square } | null {
  if (ref === null || ref === undefined) return null
  const move = typeof ref === 'string' ? { from: ref.slice(0, 2), to: ref.slice(2, 4) } : ref
  return isSquare(move.from) && isSquare(move.to) ? move : null
}

function isMap(dests: Dests): dests is ReadonlyMap<Square, readonly Square[]> {
  return dests instanceof Map
}

function destsFrom(dests: Dests | undefined, from: Square): readonly Square[] {
  if (dests === undefined) return []
  return (isMap(dests) ? dests.get(from) : dests[from]) ?? []
}

function squareOf(target: EventTarget | null): Square | null {
  return target instanceof Element ? (target.closest('[data-sq]')?.getAttribute('data-sq') ?? null) : null
}

function capturePointer(element: Element | null, id: number): void {
  try {
    element?.setPointerCapture(id)
  } catch {
    // ponteiro que já acabou, ou ambiente sem captura: o arrasto segue sem ela
  }
}

function releasePointer(element: Element | null, id: number): void {
  try {
    element?.releasePointerCapture(id)
  } catch {
    // nada a soltar
  }
}

/**
 * Tabuleiro controlado e só de apresentação. Desenha o `fen` que recebe e emite a tentativa de
 * lance; nunca muda a posição sozinho (N1). Gestos: tocar origem e destino, arrastar, e teclado
 * (setas andam pelas 64 casas, Enter ou Espaço escolhe, Esc cancela).
 */
export function Board({
  fen,
  orientation = 'white',
  movable = false,
  dests,
  lastMove,
  highlights,
  mated,
  arrow,
  target,
  label,
  announcement,
  onMoveAttempt,
  onIllegalAttempt,
  showDests = true,
  inset,
  className,
  quiet = false,
  overlay,
}: BoardProps) {
  const position = useMemo(() => parseFen(fen), [fen])
  const [selected, setSelected] = useState<Square | null>(null)
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null)
  const [focusSq, setFocusSq] = useState<Square | null>(null)
  const [dragFrom, setDragFrom] = useState<Square | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [seen, setSeen] = useState({ fen, movable, announcement })

  const gridRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const firstPromoRef = useRef<HTMLButtonElement>(null)
  const press = useRef<Press | null>(null)
  const skipClick = useRef(false)
  const helpId = useId()

  // Posição nova, tabuleiro travado ou anúncio novo: o que estava escolhido deixa de valer.
  if (seen.fen !== fen || seen.movable !== movable || seen.announcement !== announcement) {
    if (seen.fen !== fen || seen.movable !== movable) {
      setSelected(null)
      setPromo(null)
      setDragFrom(null)
    }
    setNotice(null)
    setSeen({ fen, movable, announcement })
  }

  const last = moveOf(lastMove)
  const arrowMove = moveOf(arrow)
  const selectedDests = selected === null ? [] : destsFrom(dests, selected)
  const tabSq = focusSq ?? squareAt(0, 7, orientation)
  const promoColor = promo === null ? null : (position.pieces.get(promo.from)?.color ?? 'w')

  const pieceEl = (sq: Square) => svgRef.current?.querySelector<SVGGElement>(`[data-p="${sq}"]`) ?? null

  const focusSquare = (sq: Square) => {
    gridRef.current?.querySelector<HTMLElement>(`[data-sq="${sq}"]`)?.focus()
  }

  const dropPress = () => {
    const current = press.current
    press.current = null
    if (current?.dragging) {
      const element = pieceEl(current.sq)
      if (element) element.style.transform = ''
      releasePointer(gridRef.current, current.id)
    }
  }

  // Um arrasto que ainda estava no ar acaba quando a posição muda ou o tabuleiro trava.
  // biome-ignore lint/correctness/useExhaustiveDependencies: PLY-02 - roda de propósito a cada posição nova; fen e movable são o gatilho
  useEffect(() => dropPress, [fen, movable])

  // Um som por lance que chega ao tabuleiro.
  const sounded = useRef({ fen, pieces: position.pieces })
  useEffect(() => {
    const before = sounded.current
    sounded.current = { fen, pieces: position.pieces }
    const move = moveOf(lastMove)
    if (before.fen !== fen && move && !quiet) play(moveSound(before.pieces, position.pieces, move.from, move.to))
  }, [fen, lastMove, quiet, position.pieces])

  useEffect(() => {
    if (promo !== null) firstPromoRef.current?.focus()
  }, [promo])

  const canPick = (sq: Square): boolean => {
    if (!movable) return false
    const piece = position.pieces.get(sq)
    if (piece === undefined) return false
    return position.turn === null ? destsFrom(dests, sq).length > 0 : piece.color === position.turn
  }

  const attempt = (from: Square, to: Square) => {
    const piece = position.pieces.get(from)
    if (piece?.type === 'p' && to.endsWith(piece.color === 'w' ? '8' : '1')) {
      setPromo({ from, to })
      return
    }
    setSelected(null)
    onMoveAttempt?.({ from, to })
  }

  const reject = (from: Square, to: Square) => {
    setSelected(null)
    setNotice(t('ui.board.illegal', { square: from }))
    play('ilegal')
    onIllegalAttempt?.({ from, to })
  }

  const activate = (sq: Square) => {
    if (!movable || promo !== null) return
    if (selected === null) {
      if (canPick(sq)) {
        setSelected(sq)
        setNotice(null)
      }
      return
    }
    if (sq === selected) {
      setSelected(null)
      return
    }
    if (destsFrom(dests, selected).includes(sq)) {
      attempt(selected, sq)
      return
    }
    if (canPick(sq)) {
      setSelected(sq)
      return
    }
    reject(selected, sq)
  }

  const squareFromPoint = (x: number, y: number): Square | null => {
    const rect = gridRef.current?.getBoundingClientRect()
    if (rect === undefined || rect.width === 0 || rect.height === 0) return null
    const col = Math.floor(((x - rect.left) / rect.width) * 8)
    const row = Math.floor(((y - rect.top) / rect.height) * 8)
    return col < 0 || col > 7 || row < 0 || row > 7 ? null : squareAt(col, row, orientation)
  }

  const followPointer = (current: Press, x: number, y: number, lifted: boolean) => {
    const rect = gridRef.current?.getBoundingClientRect()
    const element = pieceEl(current.sq)
    if (rect === undefined || rect.width === 0 || element === null) return
    const unit = 80 / rect.width
    const { col, row } = placeOf(current.sq, orientation)
    const px = Math.min(80, Math.max(0, (x - rect.left) * unit))
    const py = Math.min(80, Math.max(0, (y - rect.top) * unit - (lifted ? 6 : 0)))
    element.style.transform = `translate(${(px - col * 10 - 5).toFixed(2)}px, ${(py - row * 10 - 5).toFixed(2)}px)`
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!movable || promo !== null || event.button !== 0 || !event.isPrimary) return
    const sq = squareOf(event.target)
    if (sq === null || !canPick(sq)) return
    press.current = { sq, x: event.clientX, y: event.clientY, id: event.pointerId, dragging: false }
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const current = press.current
    if (current === null || current.id !== event.pointerId) return
    if (!current.dragging) {
      if (Math.hypot(event.clientX - current.x, event.clientY - current.y) < DRAG_THRESHOLD) return
      current.dragging = true
      capturePointer(gridRef.current, event.pointerId)
      setSelected(current.sq)
      setDragFrom(current.sq)
      setNotice(null)
    }
    followPointer(current, event.clientX, event.clientY, event.pointerType === 'touch')
  }

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const current = press.current
    if (current === null || current.id !== event.pointerId) return
    const wasDragging = current.dragging
    dropPress()
    if (!wasDragging) return
    setDragFrom(null)
    // O navegador ainda manda um clique depois de soltar: ele não é um segundo gesto.
    skipClick.current = true
    window.setTimeout(() => {
      skipClick.current = false
    }, 0)
    const to = squareFromPoint(event.clientX, event.clientY)
    if (to === current.sq) return
    if (to === null) {
      setSelected(null)
      return
    }
    if (destsFrom(dests, current.sq).includes(to)) attempt(current.sq, to)
    else reject(current.sq, to)
  }

  const onPointerCancel = () => {
    const wasDragging = press.current?.dragging === true
    dropPress()
    if (wasDragging) {
      setDragFrom(null)
      setSelected(null)
    }
  }

  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    if (skipClick.current) {
      skipClick.current = false
      return
    }
    const sq = squareOf(event.target)
    if (sq !== null) activate(sq)
  }

  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    const sq = squareOf(event.target)
    if (sq !== null) setFocusSq(sq)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const sq = squareOf(event.target)
    if (sq === null) return
    const { col, row } = placeOf(sq, orientation)
    let next: { col: number; row: number }
    switch (event.key) {
      case 'ArrowLeft':
        next = { col: col - 1, row }
        break
      case 'ArrowRight':
        next = { col: col + 1, row }
        break
      case 'ArrowUp':
        next = { col, row: row - 1 }
        break
      case 'ArrowDown':
        next = { col, row: row + 1 }
        break
      case 'Home':
        next = { col: 0, row }
        break
      case 'End':
        next = { col: 7, row }
        break
      case 'Enter':
      case ' ':
        event.preventDefault()
        activate(sq)
        return
      case 'Escape':
        if (selected !== null) {
          event.preventDefault()
          setSelected(null)
          setNotice(t('ui.board.cancelled'))
        }
        return
      default:
        return
    }
    event.preventDefault()
    if (next.col >= 0 && next.col <= 7 && next.row >= 0 && next.row <= 7) {
      focusSquare(squareAt(next.col, next.row, orientation))
    }
  }

  const closePromo = (piece: PromotionPiece | null) => {
    if (promo === null) return
    const { from, to } = promo
    const hadFocus = document.activeElement instanceof Element && document.activeElement.closest('.promo') !== null
    setPromo(null)
    setSelected(null)
    if (hadFocus) focusSquare(piece === null ? from : to)
    if (piece === null) setNotice(t('ui.board.cancelled'))
    else onMoveAttempt?.({ from, to, promotion: piece })
  }

  const nameOf = (sq: Square): string => {
    const piece = position.pieces.get(sq)
    const name =
      piece === undefined
        ? t('ui.board.square.empty', { square: sq })
        : t('ui.board.square.piece', { square: sq, piece: t(`ui.board.piece.${piece.color}${piece.type}`) })
    return selectedDests.includes(sq) ? t('ui.board.square.dest', { name }) : name
  }

  const painted = new Set<Square>(highlights ?? [])
  if (last !== null) {
    painted.add(last.from)
    painted.add(last.to)
  }

  const drawPiece = ([sq, piece]: readonly [Square, Piece]) => {
    const { col, row } = placeOf(sq, orientation)
    const slides = last !== null && last.to === sq && last.from !== sq
    let style: CSSProperties | undefined
    if (slides) {
      const start = placeOf(last.from, orientation)
      style = { '--dx': `${(start.col - col) * 10}px`, '--dy': `${(start.row - row) * 10}px` } as CSSProperties
    }
    return (
      <g
        key={slides ? `${sq}<${last.from}|${fen}` : `${sq}${piece.color}${piece.type}`}
        className={cx(
          'pc',
          piece.color === 'w' ? 'pcw' : 'pcb',
          slides && 'slide',
          dragFrom === sq && 'drag',
          selected === sq && 'up',
        )}
        data-p={sq}
        data-piece={`${piece.color}${piece.type}`}
        style={style}
      >
        <svg x={col * 10} y={row * 10} width="10" height="10" viewBox="0 0 40 40" aria-hidden="true">
          <PieceShape type={piece.type} color={piece.color} />
        </svg>
      </g>
    )
  }

  // A peça que está sendo arrastada é desenhada por último, por cima das outras.
  const pieces = [...position.pieces].sort(([a], [b]) => Number(a === dragFrom) - Number(b === dragFrom))

  const center = (sq: Square) => {
    const { col, row } = placeOf(sq, orientation)
    return { x: col * 10 + 5, y: row * 10 + 5 }
  }

  const drawArrow = () => {
    if (arrowMove === null) return null
    const a = center(arrowMove.from)
    const b = center(arrowMove.to)
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    if (length === 0) return null
    const ux = (b.x - a.x) / length
    const uy = (b.y - a.y) / length
    const head = `M${b.x - ux * 5 - uy * 2.4} ${b.y - uy * 5 + ux * 2.4}L${b.x} ${b.y}L${b.x - ux * 5 + uy * 2.4} ${b.y - uy * 5 - ux * 2.4}`
    return (
      <>
        <line className="arw" x1={a.x} y1={a.y} x2={b.x - ux * 3.4} y2={b.y - uy * 3.4} />
        <path className="arw" d={head} />
      </>
    )
  }

  const selectedAt = selected === null ? null : center(selected)
  const targetAt = target === null || target === undefined || !isSquare(target) ? null : center(target)

  return (
    <div className={cx('bwrap', inset && 'inset', className)} data-orientation={orientation}>
      <svg ref={svgRef} className="board" viewBox="0 0 80 80" aria-hidden="true" focusable="false">
        {INDEXES.map((row) =>
          INDEXES.map((col) => {
            const sq = squareAt(col, row, orientation)
            return (
              <rect
                key={sq}
                className={isLightSquare(sq) ? 'sq sqL' : 'sq sqD'}
                x={col * 10}
                y={row * 10}
                width="10"
                height="10"
              />
            )
          }),
        )}
        {mated && isSquare(mated) ? (
          <rect
            className="mate"
            data-mate={mated}
            x={placeOf(mated, orientation).col * 10}
            y={placeOf(mated, orientation).row * 10}
            width="10"
            height="10"
          />
        ) : null}
        {[...painted].filter(isSquare).map((sq) => {
          const { col, row } = placeOf(sq, orientation)
          return <rect key={sq} className="hl" data-hl={sq} x={col * 10} y={row * 10} width="10" height="10" />
        })}
        {selectedAt !== null ? (
          <>
            <rect className="sel" x={selectedAt.x - 4.4} y={selectedAt.y - 4.4} width="8.8" height="8.8" rx="1.5" />
            <rect className="sel2" x={selectedAt.x - 3.7} y={selectedAt.y - 3.7} width="7.4" height="7.4" rx="1" />
          </>
        ) : null}
        {showDests
          ? selectedDests.filter(isSquare).map((sq) => {
              const { x, y } = center(sq)
              return position.pieces.has(sq) ? (
                <circle key={sq} className="dstc" data-dest={sq} cx={x} cy={y} r="4.3" />
              ) : (
                <circle key={sq} className="dst" data-dest={sq} cx={x} cy={y} r="1.5" />
              )
            })
          : null}
        {pieces.map(drawPiece)}
        {/* As coordenadas por cima das peças: uma peça não pode esconder a letra da coluna. */}
        {INDEXES.map((index) => (
          <text key={`f${index}`} className={index % 2 === 0 ? 'co d' : 'co'} x={index * 10 + 8.7} y="78.5">
            {squareAt(index, 7, orientation).charAt(0)}
          </text>
        ))}
        {INDEXES.map((index) => (
          <text key={`r${index}`} className={index % 2 === 1 ? 'co d' : 'co'} x="1.3" y={index * 10 + 1.7}>
            {squareAt(0, index, orientation).charAt(1)}
          </text>
        ))}
        {targetAt !== null ? <circle className="tgt" cx={targetAt.x} cy={targetAt.y} r="2.2" /> : null}
        {drawArrow()}
      </svg>
      {overlay}
      {/* biome-ignore lint/a11y/useSemanticElements: UI-05 - grade ARIA de casas focáveis (https://www.w3.org/WAI/ARIA/apg/patterns/grid/); não é tabela de dados */}
      <div
        ref={gridRef}
        className={cx('bgrid', movable && 'on', dragFrom !== null && 'dragging')}
        role="grid"
        aria-label={label ?? t('ui.board.label')}
        aria-describedby={movable ? helpId : undefined}
        onClick={onClick}
        onKeyDown={onKeyDown}
        onFocus={onFocus}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      >
        {INDEXES.map((row) => (
          // biome-ignore lint/a11y/useSemanticElements: UI-05 - linha da grade ARIA de casas
          // biome-ignore lint/a11y/useFocusableInteractive: UI-05 - o foco fica nas casas, não na linha
          <div key={row} className="brow" role="row">
            {INDEXES.map((col) => {
              const sq = squareAt(col, row, orientation)
              return (
                // biome-ignore lint/a11y/useSemanticElements: UI-05 - casa da grade ARIA do tabuleiro
                <div
                  key={sq}
                  role="gridcell"
                  className={cx('bsq', canPick(sq) && 'mv')}
                  data-sq={sq}
                  tabIndex={promo === null && sq === tabSq ? 0 : -1}
                  aria-label={nameOf(sq)}
                  aria-selected={movable ? selected === sq : undefined}
                />
              )
            })}
          </div>
        ))}
      </div>
      {promo !== null ? (
        <div
          className="promo"
          role="dialog"
          aria-modal="true"
          aria-label={t('ui.board.promotion.title')}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault()
              closePromo(null)
            }
          }}
        >
          <div className="promo-box">
            <b>{t('ui.board.promotion.title')}</b>
            <div className="promo-row">
              {PROMOTIONS.map((piece, index) => (
                <button
                  key={piece}
                  ref={index === 0 ? firstPromoRef : undefined}
                  type="button"
                  className="promo-pc"
                  aria-label={t(`ui.board.promotion.${piece}`)}
                  onClick={() => closePromo(piece)}
                >
                  <svg
                    className={promoColor === 'b' ? 'pcb' : 'pcw'}
                    viewBox="0 0 40 40"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <PieceShape type={piece} color={promoColor ?? 'w'} />
                  </svg>
                </button>
              ))}
            </div>
            <button type="button" className="pbtn gh fit" onClick={() => closePromo(null)}>
              {t('ui.board.promotion.cancel')}
            </button>
          </div>
        </div>
      ) : null}
      <p className="sr" id={helpId}>
        {t('ui.board.help')}
      </p>
      <div className="sr" aria-live="polite" aria-atomic="true">
        {notice ?? announcement ?? ''}
      </div>
    </div>
  )
}
