import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cx } from './cx'
import { Icon, type IconName } from './Icon'
import { UiLink } from './Link'

export interface PageHeaderProps {
  title: ReactNode
  subtitle?: ReactNode
  /** O que vem antes do título: `<IconSquare>`, `<Mark>` dentro de `.amk`, avatar. */
  lead?: ReactNode
  /** O que vem depois: `<Pill>`, `<IconButton>`. */
  trailing?: ReactNode
  /** Nível do título. A tela tem um `h1`; cabeçalho dentro de painel usa 2. */
  level?: 1 | 2
  className?: string
}

/** Cabeçalho de tela (`.ah`): ícone, título com linha de apoio e um item à direita. */
export function PageHeader({ title, subtitle, lead, trailing, level = 1, className }: PageHeaderProps) {
  const Title = level === 1 ? 'h1' : 'h2'
  return (
    <div className={cx('ah', className)}>
      {lead}
      <div className="tt">
        <Title>{title}</Title>
        {subtitle !== undefined ? <small>{subtitle}</small> : null}
      </div>
      {trailing}
    </div>
  )
}

export type IconButtonProps = {
  icon: IconName
  /** Nome acessível, já traduzido: o botão não tem texto visível. */
  label: string
  className?: string
} & (
  | (Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children' | 'aria-label'> & { to?: undefined })
  | { to: string; onClick?: () => void }
)

/** Botão redondo só com ícone (`.ib`), com 44 px de alvo. */
export function IconButton({ icon, label, className, ...rest }: IconButtonProps) {
  const classes = cx('ib', className)
  if (typeof rest.to === 'string') {
    return (
      <UiLink className={classes} to={rest.to} onClick={rest.onClick} aria-label={label}>
        <Icon name={icon} />
      </UiLink>
    )
  }
  const { type = 'button', to: _to, ...button } = rest
  return (
    <button type={type} className={classes} aria-label={label} {...button}>
      <Icon name={icon} />
    </button>
  )
}
