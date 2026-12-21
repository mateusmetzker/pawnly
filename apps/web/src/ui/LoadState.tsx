import type { ReactNode } from 'react'
import { t } from '../lib/i18n'
import { cx } from './cx'
import { PipEmpty } from './Pip'

export type LoadStatus = 'loading' | 'error' | 'ready'

export interface LoadStateProps {
  state: LoadStatus
  /** Chamado pelo botão "Tentar de novo" do estado de erro. */
  onRetry?: () => void
  /** O conteúdo da tela; só aparece em `ready`. */
  children?: ReactNode
  /** Frases próprias, já traduzidas. */
  loadingText?: ReactNode
  errorText?: ReactNode
  className?: string
}

/** Carga, erro com "Tentar de novo" e conteúdo pronto (UI-08). */
export function LoadState({ state, onRetry, children, loadingText, errorText, className }: LoadStateProps) {
  if (state === 'ready') return <>{children}</>
  if (state === 'loading') {
    return (
      <div className={cx('load', className)} role="status">
        <span className="load-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span>{loadingText ?? t('ui.loadState.loading')}</span>
      </div>
    )
  }
  return (
    <PipEmpty
      className={className}
      mood="pensando"
      text={errorText ?? t('ui.loadState.error')}
      action={{ label: t('ui.loadState.retry'), icon: 'sync', onClick: onRetry }}
    />
  )
}
