import type { ReactNode } from 'react'
import { t } from '../lib/i18n'
import { cx } from './cx'
import { Icon } from './Icon'
import { useOnline } from './useOnline'

export interface OfflineNoticeProps {
  /** Texto do aviso, já traduzido. Padrão: "Offline. O que já foi baixado continua funcionando." */
  text?: ReactNode
  /** Força o estado, sem olhar o navegador (testes e vitrine). */
  online?: boolean
  className?: string
}

/** Aviso "Offline" em pílula noturna. Sem rede aparece; com rede, não desenha nada (PWA-04). */
export function OfflineNotice({ text, online, className }: OfflineNoticeProps) {
  const actual = useOnline()
  if (online ?? actual) return null
  return (
    <div className={cx('offl', className)} role="status">
      <Icon name="wifioff" />
      <span>{text ?? t('ui.offline.notice')}</span>
    </div>
  )
}
