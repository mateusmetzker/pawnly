import type { ReactNode } from 'react'
import { cx } from './cx'
import { Icon, type IconName } from './Icon'
import { IconSquare, type IconSquareVariant } from './IconSquare'
import { UiLink } from './Link'

export type ListRowState = 'default' | 'done' | 'current' | 'locked'

export interface ListRowProps {
  title: ReactNode
  subtitle?: ReactNode
  /** Ícone pequeno antes do subtítulo (o relógio dos minutos, por exemplo). */
  subtitleIcon?: IconName
  /** `done` pinta de Volt, `current` contorna de Ink, `locked` esmaece. */
  state?: ListRowState
  /** Quadrado de ícone à esquerda; a cor segue o estado. */
  icon?: IconName
  /** Número à esquerda (lista de passos); vira o check quando `done`. */
  number?: number | string
  /** Ícone do círculo à direita. Sem ele: check em `done`, cadeado em `locked`, seta nas linhas clicáveis. */
  trailing?: IconName | null
  /** Com `to` a linha é um link; com `onClick`, um botão; sem os dois, só texto. */
  to?: string
  onClick?: () => void
  className?: string
}

const STATE_CLASS = { default: null, done: 'done', current: 'cur', locked: 'lock' } as const
const STATE_ICON: Record<ListRowState, IconSquareVariant> = {
  default: 'glass',
  done: 'volt',
  current: 'ink',
  locked: 'glass',
}

/** Linha de lista das telas (`.les`): lição da trilha, passo da lição, variação da abertura. */
export function ListRow({
  title,
  subtitle,
  subtitleIcon,
  state = 'default',
  icon,
  number,
  trailing,
  to,
  onClick,
  className,
}: ListRowProps) {
  const clickable = to !== undefined || onClick !== undefined
  const end =
    trailing === undefined
      ? state === 'done'
        ? 'check'
        : state === 'locked'
          ? 'lock'
          : clickable
            ? 'arrow'
            : null
      : trailing
  const classes = cx('les', STATE_CLASS[state], className)
  const content = (
    <>
      {icon ? <IconSquare icon={icon} variant={STATE_ICON[state]} /> : null}
      {icon === undefined && number !== undefined ? (
        <span className="n">{state === 'done' ? <Icon name="check" /> : number}</span>
      ) : null}
      <span className="t">
        <b>{title}</b>
        {subtitle !== undefined ? (
          <small>
            {subtitleIcon ? <Icon name={subtitleIcon} /> : null}
            {subtitle}
          </small>
        ) : null}
      </span>
      {end ? (
        <span className="st">
          <Icon name={end} />
        </span>
      ) : null}
    </>
  )
  if (to !== undefined) {
    return (
      <UiLink className={classes} to={to} onClick={onClick} aria-current={state === 'current' ? 'step' : undefined}>
        {content}
      </UiLink>
    )
  }
  if (onClick !== undefined) {
    return (
      <button
        type="button"
        className={classes}
        onClick={onClick}
        aria-current={state === 'current' ? 'step' : undefined}
      >
        {content}
      </button>
    )
  }
  return (
    <div className={classes} aria-current={state === 'current' ? 'step' : undefined}>
      {content}
    </div>
  )
}

export interface ActionRowProps {
  icon: IconName
  title: ReactNode
  subtitle?: ReactNode
  /** A ação principal da tela: ícone e seta em Ink. */
  primary?: boolean
  to?: string
  onClick?: () => void
  className?: string
}

/** Atalho da tela inicial (`.abtn`): ícone, título, apoio e a seta. */
export function ActionRow({ icon, title, subtitle, primary, to, onClick, className }: ActionRowProps) {
  const classes = cx('abtn', primary && 'p', className)
  const content = (
    <>
      <IconSquare icon={icon} variant={primary ? 'ink' : 'volt'} />
      <span className="t">
        {title}
        {subtitle !== undefined ? <small>{subtitle}</small> : null}
      </span>
      <span className="go">
        <Icon name="arrow" />
      </span>
    </>
  )
  if (to !== undefined) {
    return (
      <UiLink className={classes} to={to} onClick={onClick}>
        {content}
      </UiLink>
    )
  }
  return (
    <button type="button" className={classes} onClick={onClick}>
      {content}
    </button>
  )
}
