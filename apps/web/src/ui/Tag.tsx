import type { ReactNode } from 'react'
import { cx } from './cx'
import { Icon, type IconName } from './Icon'

/** Etiqueta em pílula de vidro com o ponto Volt (`.tag.glass`). */
export function Tag({ className, children }: { className?: string; children?: ReactNode }) {
  return <span className={cx('tag', 'glass', className)}>{children}</span>
}

export interface PillProps {
  /** Preenchida de Volt, com texto Ink. */
  volt?: boolean
  icon?: IconName
  className?: string
  children?: ReactNode
}

/** Pílula pequena de estado (`.pill`, `.pill.v`). */
export function Pill({ volt, icon, className, children }: PillProps) {
  return (
    <span className={cx('pill', volt && 'v', className)}>
      {icon ? <Icon name={icon} /> : null}
      {children}
    </span>
  )
}
