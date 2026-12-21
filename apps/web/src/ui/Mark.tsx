import { cx } from './cx'
import { layer } from './Pip/art'

/** Marca do Pawnly: o Pip. Decorativa; o nome fica no link que a contém. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg className={cx('mk', className)} viewBox="0 -8 120 140" aria-hidden="true" focusable="false">
      {layer('base')}
      {layer('olhos-feliz')}
      {layer('rosto-feliz')}
    </svg>
  )
}
