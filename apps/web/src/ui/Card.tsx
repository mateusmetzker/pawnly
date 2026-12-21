import type { HTMLAttributes, ReactNode } from 'react'
import { cx } from './cx'

type Box = 'div' | 'section' | 'article' | 'aside' | 'li'

export interface CardProps extends HTMLAttributes<HTMLElement> {
  /** Cartão noturno (`.card.n`): fundo Night, texto claro e ícones em Volt. */
  night?: boolean
  as?: Box
  children?: ReactNode
}

/** Cartão de vidro das telas do app (`.card`). */
export function Card({ night, as: As = 'div', className, children, ...rest }: CardProps) {
  return (
    <As className={cx('card', night && 'n', className)} {...rest}>
      {children}
    </As>
  )
}

export interface GlassProps extends HTMLAttributes<HTMLElement> {
  as?: Box | 'nav' | 'header' | 'span'
  children?: ReactNode
}

/** Superfície de vidro fosco (`.glass`), sem recuo nem raio: quem usa decide. */
export function Glass({ as: As = 'div', className, children, ...rest }: GlassProps) {
  return (
    <As className={cx('glass', className)} {...rest}>
      {children}
    </As>
  )
}
