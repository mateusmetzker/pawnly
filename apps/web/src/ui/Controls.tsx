import type { ReactNode } from 'react'
import { cx } from './cx'
import { Icon, type IconName } from './Icon'

export interface FeedbackProps {
  /** `ok`: Volt. `no`: vidro forte. `info`: vidro. */
  tone?: 'ok' | 'no' | 'info'
  icon?: IconName
  /** Passe `status` quando a faixa aparece em resposta a um gesto. */
  role?: 'status' | 'alert'
  className?: string
  children?: ReactNode
}

/** Faixa de recado dentro da tela (`.fb`). */
export function Feedback({ tone = 'info', icon, role, className, children }: FeedbackProps) {
  return (
    <div className={cx('fb', tone, className)} role={role}>
      {icon ? <Icon name={icon} /> : null}
      <span>{children}</span>
    </div>
  )
}

export interface SwitchProps {
  checked: boolean
  onChange: (checked: boolean) => void
  /** Texto do ajuste; é também o nome acessível. */
  label: ReactNode
  /** Linha de apoio abaixo do texto. */
  hint?: ReactNode
  disabled?: boolean
  className?: string
}

/** Chave liga e desliga (`.sw`). A linha inteira é o botão, com 44 px de altura. */
export function Switch({ checked, onChange, label, hint, disabled, className }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      className={cx('sw', className)}
      onClick={() => onChange(!checked)}
    >
      <i className="swk" />
      <span className="swt">
        {label}
        {hint !== undefined ? <small>{hint}</small> : null}
      </span>
    </button>
  )
}

export interface SegmentedOption<T extends string> {
  value: T
  label: ReactNode
  icon?: IconName
}

export interface SegmentedProps<T extends string> {
  options: ReadonlyArray<SegmentedOption<T>>
  value: T
  onChange: (value: T) => void
  /** Nome acessível do grupo, já traduzido. */
  label: string
  className?: string
}

/** Escolha entre poucas opções em pílula (`.seg`): tema, plataforma, cor. */
export function Segmented<T extends string>({ options, value, onChange, label, className }: SegmentedProps<T>) {
  return (
    <fieldset className={cx('seg', className)} aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.icon ? <Icon name={option.icon} /> : null}
          {option.label}
        </button>
      ))}
    </fieldset>
  )
}
