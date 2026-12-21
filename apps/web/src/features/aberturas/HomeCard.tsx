import { suggestOpening } from '@pawnly/core'
import { t } from '../../lib/i18n'
import { useOpenings, useSnapshot } from '../../lib/store'
import { ActionRow } from '../../ui'
import { countText, seenOf } from './Aberturas'
import { openingPath } from './paths'

/** O atalho da tela inicial: treinar a abertura que ainda tem variação por ver. */
export function OpeningHomeCard() {
  const openings = useOpenings()
  const snapshot = useSnapshot()
  const next = suggestOpening(openings.data?.openings ?? [], snapshot.openings.items)
  if (!next) return null
  return (
    <ActionRow
      icon="book"
      title={t('aberturas.home.title')}
      subtitle={t('aberturas.home.detail', { name: next.name, count: countText(seenOf(next, snapshot)) })}
      to={openingPath(next.id)}
    />
  )
}
