import { t, tn } from '../../lib/i18n'
import { useSnapshot } from '../../lib/store'
import { ActionRow } from '../../ui'

/** O lance do dia na abertura (CLB-08). */
export function DailyCard() {
  const snapshot = useSnapshot()
  return (
    <ActionRow
      icon="clock"
      title={t('clube.daily.title')}
      subtitle={snapshot.daily.done ? t('clube.daily.done') : t('clube.daily.open')}
      to="/app/lance"
    />
  )
}

/** A revisão que venceu (CLB-09) e o caderno (CLB-10). */
export function ClubeCard() {
  const snapshot = useSnapshot()
  const due = snapshot.review.filter((item) => item.due <= snapshot.today).length
  return (
    <>
      {due > 0 ? (
        <ActionRow
          icon="sync"
          title={t('clube.review.title')}
          subtitle={tn('clube.review.due', due)}
          to="/app/revisao"
        />
      ) : null}
      <ActionRow
        icon="book"
        title={t('clube.album.title')}
        subtitle={t('clube.album.count', { done: snapshot.lessons.done, total: snapshot.lessons.total })}
        to="/app/caderno"
      />
    </>
  )
}
