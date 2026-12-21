import { type MouseEvent, type ReactNode, useId } from 'react'
import { t } from '../lib/i18n'
import { cx } from './cx'
import { Icon } from './Icon'
import { useOnline } from './useOnline'

export interface NeedsNetworkProps {
  /** O controle (ou o grupo de controles) que só funciona com rede. */
  children: ReactNode
  /** Frase que explica, já traduzida. Padrão: "Precisa de internet. ...". */
  reason?: ReactNode
  /** Força o estado, sem olhar o navegador (testes e vitrine). */
  online?: boolean
  className?: string
}

function swallow(event: MouseEvent<HTMLFieldSetElement>): void {
  event.preventDefault()
  event.stopPropagation()
}

/**
 * Desliga o filho enquanto não há rede e diz o motivo (PWA-04). Botões e campos ficam
 * `disabled` de verdade; link perde o clique. Com rede, não muda nada.
 */
export function NeedsNetwork({ children, reason, online, className }: NeedsNetworkProps) {
  const actual = useOnline()
  const offline = !(online ?? actual)
  const reasonId = useId()
  return (
    <fieldset
      className={cx('nn', className)}
      disabled={offline}
      aria-describedby={offline ? reasonId : undefined}
      onClickCapture={offline ? swallow : undefined}
    >
      {children}
      {offline ? (
        <p className="nn-why" id={reasonId}>
          <Icon name="wifioff" />
          <span>{reason ?? t('ui.offline.needsNetwork')}</span>
        </p>
      ) : null}
    </fieldset>
  )
}
