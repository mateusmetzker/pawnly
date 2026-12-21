import './app.css'
import { pipStage } from '@pawnly/core'
import { useMemo } from 'react'
import { Outlet, ScrollRestoration, useLocation } from 'react-router'
import { hasText, t, tn } from '../lib/i18n'
import { UpdatePrompt } from '../lib/pwa'
import { useSession } from '../lib/session'
import { store, useCelebration, useSnapshot, useStoreStatus } from '../lib/store'
import {
  Card,
  Feedback,
  Icon,
  OfflineNotice,
  PipCelebration,
  PipStageContext,
  type ShellItem,
  ShellLayout,
  UiLink,
} from '../ui'
import { useRegistry } from './useRegistry'

function celebrationText(celebration: NonNullable<ReturnType<typeof useCelebration>>): string | undefined {
  if (celebration.kind === 'level_up') {
    const name = `core.level.${celebration.level}`
    return t('app.celebration.pip.level_up', { level: celebration.level, name: hasText(name) ? t(name) : '' })
  }
  const title = `core.trailLevel.${celebration.levelId}`
  return hasText(title) ? t('app.celebration.pip.trail_level_done', { title: t(title) }) : undefined
}

/** O fim da barra lateral do desktop: a sequência de dias e a pessoa, com o caminho para os ajustes. */
function SideFooter() {
  const snapshot = useSnapshot()
  const session = useSession()
  const initial = session.user?.email.slice(0, 1).toUpperCase()
  return (
    <>
      <Card night className="sfoot">
        <div className="row">
          <span className="flm">
            <Icon name="flame" />
          </span>
          <div>
            <b>{tn('app.side.streak', snapshot.streak.current)}</b>
            <br />
            <small>{snapshot.streak.activeToday ? t('app.side.goalDone') : t('app.side.goal')}</small>
          </div>
        </div>
      </Card>
      <UiLink className="row suser" to="/app/ajustes">
        <span className="av">{initial ?? <Icon name="pawn" />}</span>
        <span>
          <b>{session.user?.email ?? t('app.side.guest')}</b>
          <br />
          <small className="mut">{t('app.side.settings')}</small>
        </span>
      </UiLink>
    </>
  )
}

/**
 * A casca do app: liga o registro de features ao `ShellLayout` do kit. Só
 * aparece na navegação o que está registrado.
 */
export function AppShell() {
  const registry = useRegistry()
  const { pathname } = useLocation()
  const status = useStoreStatus()
  const celebration = useCelebration()
  const snapshot = useSnapshot()

  const items: ShellItem[] = useMemo(
    () => registry.navItems.map(({ labelKey, ...item }) => ({ ...item, label: t(labelKey) })),
    [registry],
  )
  const immersive = registry.immersiveBases.some((base) => pathname === base || pathname.startsWith(`${base}/`))

  return (
    <PipStageContext.Provider value={pipStage(snapshot.lessons.done)}>
      <ShellLayout
        items={items}
        currentPath={pathname}
        homeTo="/app"
        immersive={immersive}
        sideFooter={<SideFooter />}
        header={
          <>
            <OfflineNotice />
            {status.ready && !status.persistent ? (
              <Feedback tone="no" icon="shield" role="status">
                {t('app.storage.notSaving')}
              </Feedback>
            ) : null}
            <UpdatePrompt />
            {celebration ? (
              <PipCelebration
                celebration={celebration}
                text={celebrationText(celebration)}
                onClose={() => store.dismissCelebration()}
              />
            ) : null}
          </>
        }
      >
        <Outlet />
        <ScrollRestoration />
      </ShellLayout>
    </PipStageContext.Provider>
  )
}
