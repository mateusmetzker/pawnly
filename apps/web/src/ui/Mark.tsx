import { cx } from './cx'

/** Marca do Pawnly: o peão Volt no quadrado Ink. Decorativa; o nome fica no link que a contém. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg className={cx('mk', className)} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <rect className="mkb" x=".5" y=".5" width="47" height="47" rx="14" />
      <circle className="mkf" cx="24" cy="15.2" r="6.2" />
      <rect className="mkf" x="15" y="22.6" width="18" height="4" rx="2" />
      <path
        className="mkf"
        d="M19.6 27.8h8.8c.3 3.9 2.3 6.5 4.9 9.1a1.5 1.5 0 0 1-1.1 2.6H15.8a1.5 1.5 0 0 1-1.1-2.6c2.6-2.6 4.6-5.2 4.9-9.1z"
      />
    </svg>
  )
}
