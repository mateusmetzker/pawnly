import { type GameDoc, openGame } from '@pawnly/core'
import { useEffect, useState } from 'react'
import { t } from '../../lib/i18n'
import { gameDoc, useSnapshot, useStoreStatus } from '../../lib/store'
import { ActionRow } from '../../ui'

/** O atalho da tela inicial: continuar a partida em andamento ou jogar uma nova, no nível da pessoa. */
export function PlayCard() {
  const { ready, owner } = useStoreStatus()
  const snapshot = useSnapshot()
  const [saved, setSaved] = useState<{ owner: string; doc: GameDoc | null } | null>(null)

  useEffect(() => {
    if (!ready) return
    let current = true
    gameDoc.load().then(
      (doc) => {
        if (current) setSaved({ owner, doc })
      },
      () => undefined,
    )
    return () => {
      current = false
    }
  }, [ready, owner])

  const doc = saved?.owner === owner ? saved.doc : null
  const inProgress = doc !== null && openGame(doc)?.finish === null
  const level = doc?.level ?? snapshot.level
  return (
    <ActionRow
      icon="knight"
      title={t('partida.home.title')}
      subtitle={
        inProgress ? t('partida.home.resume', { level }) : t('partida.level', { level, name: t(`core.level.${level}`) })
      }
      to="/app/jogar"
    />
  )
}
