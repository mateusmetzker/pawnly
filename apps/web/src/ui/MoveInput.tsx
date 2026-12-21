import { type FormEvent, useId, useState } from 'react'
import { t } from '../lib/i18n'
import { cx } from './cx'
import { Icon } from './Icon'

export interface MoveInputProps {
  /**
   * Recebe o texto digitado, sem espaços nas pontas (ex.: "Cf3", "Nf3", "g1f3").
   * Quem chama lê o lance com o core. Devolver `false` mantém o texto no campo para corrigir.
   */
  onSubmit: (text: string) => unknown
  /** Exemplo dentro do campo, já traduzido. Padrão: "ou digite: Cf3". */
  placeholder?: string
  disabled?: boolean
  className?: string
}

/** Campo "Digite o lance": o caminho de quem joga sem arrastar peça (UI-05). */
export function MoveInput({ onSubmit, placeholder, disabled, className }: MoveInputProps) {
  const [text, setText] = useState('')
  const id = useId()

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const move = text.trim()
    if (move === '') return
    if (onSubmit(move) !== false) setText('')
  }

  return (
    <form className={cx('movein', className)} onSubmit={submit}>
      <label className="sr" htmlFor={id}>
        {t('ui.moveInput.label')}
      </label>
      <input
        id={id}
        className="fld"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={placeholder ?? t('ui.moveInput.placeholder')}
        disabled={disabled}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
      />
      <button className="pbtn fit" type="submit" disabled={disabled}>
        {t('ui.moveInput.submit')}
        <span className="ar">
          <Icon name="arrow" />
        </span>
      </button>
    </form>
  )
}
