import { t, tn } from '../../lib/i18n'
import type { SyncStatus } from '../../lib/sync'
import type { IconName } from '../../ui'

/** O que o cabeçalho do progresso precisa saber da sessão, do sync e do aparelho. */
export interface HeaderInput {
  session: 'guest' | 'signedIn' | 'expired'
  sync: SyncStatus
  /** Atividades ainda não enviadas ao servidor. */
  pending: number
  /** A pessoa ainda não concluiu nenhuma atividade. */
  empty: boolean
}

export interface HeaderView {
  subtitle: string
  pill: { label: string; icon: IconName; volt: boolean } | null
  /** Com a sessão expirada, o caminho para entrar de novo no lugar da pílula. */
  action: { label: string; to: string } | null
}

/**
 * A linha de apoio e a pílula do cabeçalho: onde o progresso está guardado e
 * se o que a pessoa fez já chegou ao servidor (PRG-05, PRG-06).
 */
export function headerView({ session, sync, pending, empty }: HeaderInput): HeaderView {
  if (session === 'expired') {
    return {
      subtitle: t('progresso.header.expired'),
      pill: null,
      action: { label: t('progresso.header.expiredAction'), to: '/app/entrar' },
    }
  }
  if (session === 'guest') {
    return {
      subtitle: t(empty ? 'progresso.header.guestNew' : 'progresso.header.guest'),
      pill: { label: t('progresso.header.guestPill'), icon: 'user', volt: false },
      action: null,
    }
  }
  if (sync === 'syncing') {
    return {
      subtitle: t('progresso.header.syncing'),
      pill: { label: t('progresso.header.syncingPill'), icon: 'sync', volt: false },
      action: null,
    }
  }
  if (sync === 'idle' && pending === 0) {
    return {
      subtitle: t('progresso.header.synced'),
      pill: { label: t('progresso.header.syncedPill'), icon: 'check', volt: true },
      action: null,
    }
  }
  return {
    subtitle: tn('progresso.header.pending', pending),
    pill: { label: t('progresso.header.pendingPill'), icon: sync === 'offline' ? 'wifioff' : 'clock', volt: false },
    action: null,
  }
}
