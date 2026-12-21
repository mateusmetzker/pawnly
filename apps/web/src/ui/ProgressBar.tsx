import { t } from '../lib/i18n'
import { cx } from './cx'

export interface ProgressBarProps {
  value: number
  /** Valor que enche a barra. Padrão: 100. */
  max?: number
  /** Nome acessível, já traduzido. */
  label?: string
  className?: string
}

/** Barra de progresso com preenchimento Volt (`.prog`). */
export function ProgressBar({ value, max = 100, label, className }: ProgressBarProps) {
  const percent = max > 0 ? Math.min(100, Math.max(0, Math.round((value / max) * 100))) : 0
  return (
    <div
      className={cx('prog', className)}
      role="progressbar"
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label ?? t('ui.progress.label')}
    >
      <i style={{ width: `${percent}%` }} />
    </div>
  )
}
