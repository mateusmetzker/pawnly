import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cx } from './cx'
import { Icon, type IconName } from './Icon'
import { UiLink, type UiLinkProps } from './Link'

interface Look {
  /** Ícone antes do texto. */
  icon?: IconName
  /** Setinha circular Volt no fim, como no botão principal do protótipo. */
  arrow?: boolean
  className?: string
  children?: ReactNode
}

type AsButton = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'> & { to?: undefined }
type AsLink = Omit<UiLinkProps, 'className' | 'children'>

export type ButtonProps = Look & {
  /** `primary`: pílula Ink. `ghost`: vidro. */
  variant?: 'primary' | 'ghost'
  /** Largura do conteúdo, em vez de ocupar a linha. */
  fit?: boolean
} & (AsButton | AsLink)

export type CtaButtonProps = Look & {
  /** `primary`: Ink com setinha Volt. `ghost`: vidro. `volt`: Volt, para fundo noturno. */
  variant?: 'primary' | 'ghost' | 'volt'
  /** Altura de 44 px em vez de 54 px. */
  small?: boolean
} & (AsButton | AsLink)

function render(classes: string, look: Look, rest: AsButton | AsLink) {
  const content = (
    <>
      {look.icon ? <Icon name={look.icon} /> : null}
      {look.children}
      {look.arrow ? (
        <span className="ar">
          <Icon name="arrow" />
        </span>
      ) : null}
    </>
  )
  if (typeof rest.to === 'string') {
    return (
      <UiLink className={classes} {...(rest as AsLink)}>
        {content}
      </UiLink>
    )
  }
  const { type = 'button', ...button } = rest as AsButton
  return (
    <button type={type} className={classes} {...button}>
      {content}
    </button>
  )
}

/** Botão das telas do app (`.pbtn`): mede em em e nunca tem menos de 44 px de alvo. Com `to`, vira link. */
export function Button({ variant = 'primary', fit, icon, arrow, className, children, ...rest }: ButtonProps) {
  const classes = cx('pbtn', variant === 'ghost' && 'gh', fit && 'fit', className)
  return render(classes, { icon, arrow, children }, rest)
}

const CTA = { primary: 'p', ghost: 'g', volt: 'v' } as const

/** Botão de página (`.btn.p`, `.g`, `.v`, `.sm`): o das chamadas grandes, fora das telas do app. */
export function CtaButton({ variant = 'primary', small, icon, arrow, className, children, ...rest }: CtaButtonProps) {
  const classes = cx('btn', CTA[variant], small && 'sm', className)
  return render(classes, { icon, arrow, children }, rest)
}
