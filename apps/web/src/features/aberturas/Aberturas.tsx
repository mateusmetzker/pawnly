import './aberturas.css'
import type { OpeningList, Snapshot } from '@pawnly/core'
import { t, tn } from '../../lib/i18n'
import { useOpenings, useSnapshot } from '../../lib/store'
import { IconSquare, ListRow, LoadState, PageHeader, Pill, PipEmpty } from '../../ui'
import { openingPath } from './paths'

type ListedOpening = OpeningList['openings'][number]

/** Quantas variações da abertura a pessoa já viu, do total: os números vêm do snapshot (OPN-01). */
export function seenOf(opening: ListedOpening, snapshot: Snapshot): { seen: number; total: number } {
  const item = Object.hasOwn(snapshot.openings.items, opening.id) ? snapshot.openings.items[opening.id] : undefined
  return { seen: item?.seen.length ?? 0, total: item?.total ?? opening.variations.length }
}

/** "2 de 5 variações". */
export function countText(count: { seen: number; total: number }): string {
  return tn('aberturas.count', count.total, { seen: count.seen })
}

/** A lista de aberturas: nome, cor a treinar, nível e quantas variações já foram vistas (OPN-01). */
export function Aberturas() {
  const openings = useOpenings()
  const snapshot = useSnapshot()
  return (
    <LoadState state={openings.state} onRetry={openings.retry}>
      {openings.data ? <OpeningRows list={openings.data.openings} snapshot={snapshot} /> : null}
    </LoadState>
  )
}

function OpeningRows({ list, snapshot }: { list: ListedOpening[]; snapshot: Snapshot }) {
  if (list.length === 0) {
    return (
      <PipEmpty
        mood="pensando"
        text={t('aberturas.pip.empty')}
        action={{ label: t('aberturas.toTrail'), to: '/app/trilha', icon: 'trail' }}
      />
    )
  }
  return (
    <>
      <PageHeader
        title={t('aberturas.title')}
        subtitle={t('aberturas.subtitle')}
        lead={<IconSquare icon="book" variant="ink" />}
        trailing={
          <Pill icon="shuffle">{countText({ seen: snapshot.openings.seen, total: snapshot.openings.total })}</Pill>
        }
      />
      <ul className="les2 opn-list" aria-label={t('aberturas.list.label')}>
        {list.map((opening) => {
          const count = seenOf(opening, snapshot)
          return (
            <li key={opening.id}>
              <ListRow
                icon="book"
                title={opening.name}
                subtitle={t('aberturas.list.detail', {
                  side: t(`aberturas.side.${opening.color}`),
                  level: opening.level,
                  count: countText(count),
                })}
                state={count.total > 0 && count.seen === count.total ? 'done' : 'default'}
                to={openingPath(opening.id)}
              />
            </li>
          )
        })}
      </ul>
    </>
  )
}
