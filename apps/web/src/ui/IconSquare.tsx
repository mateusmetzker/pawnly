import { cx } from './cx'
import { Icon, type IconName } from './Icon'

export type IconSquareVariant = 'volt' | 'ink' | 'glass'

export interface IconSquareProps {
  icon: IconName
  /** `volt`: fundo Volt e ícone Ink. `ink`: fundo Ink e ícone Volt (inverte no escuro). `glass`: vidro. */
  variant?: IconSquareVariant
  size?: 'md' | 'lg' | 'xl'
  className?: string
}

const VARIANT = { volt: null, ink: 'k', glass: 'g' } as const

/** Quadrado de ícone de canto arredondado (`.ico`). Volt aqui é sempre preenchimento. */
export function IconSquare({ icon, variant = 'volt', size, className }: IconSquareProps) {
  return (
    <span className={cx('ico', VARIANT[variant], size, className)}>
      <Icon name={icon} />
    </span>
  )
}
