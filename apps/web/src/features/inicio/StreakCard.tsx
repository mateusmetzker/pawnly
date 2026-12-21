import type { Snapshot } from '@pawnly/core'
import { t, tn } from '../../lib/i18n'
import { Card, Icon, Pill } from '../../ui'

/** O cartão da sequência de dias: o número, a meta de hoje e a semana de segunda a domingo (PRG-02, PRG-03). */
export function StreakCard({ snapshot }: { snapshot: Snapshot }) {
  const { streak, week } = snapshot
  const activeDays = week.filter((day) => day.active).length
  return (
    <Card night className="home-streak">
      <div className="row sp">
        <div className="row">
          <span className="flm">
            <Icon name="flame" />
          </span>
          <div>
            <div className="big" data-testid="streak-count">
              {streak.current}
            </div>
            <small>{tn('inicio.streak.label', streak.current)}</small>
          </div>
        </div>
        <Pill volt>{streak.activeToday ? t('inicio.streak.goalDone') : t('inicio.streak.goal')}</Pill>
      </div>
      <div className="week" role="img" aria-label={t('inicio.streak.week', { count: activeDays })}>
        {week.map((day, index) => (
          <span key={day.date} aria-hidden="true">
            {t(`inicio.streak.weekday.${index}`)}
            <i className={day.active ? 'on' : day.today ? 'today' : undefined} data-date={day.date}>
              {day.active ? <Icon name="check" /> : null}
            </i>
          </span>
        ))}
        {/* A oitava casa: quem atravessa a semana promove. */}
        <span aria-hidden="true" className="promo-casa">
          <Icon name="crown" />
        </span>
      </div>
    </Card>
  )
}
