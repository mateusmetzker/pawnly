import './inicio.css'
import { useRegistry } from '../../app/useRegistry'
import { LOCALE, t } from '../../lib/i18n'
import { useSession } from '../../lib/session'
import { useSnapshot } from '../../lib/store'
import { Icon, Mark, PageHeader, type PipMood, PipSay, UiLink } from '../../ui'
import { StreakCard } from './StreakCard'

function greetingKey(hour: number): string {
  if (hour < 12) return 'inicio.greeting.morning'
  if (hour < 18) return 'inicio.greeting.afternoon'
  return 'inicio.greeting.evening'
}

function todayLine(now: Date): string {
  const text = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' }).format(now)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** Os cartões de ordem abaixo de 30 (a trilha) ficam na coluna principal; os outros, ao lado da sequência. */
const MAIN_UNTIL = 30

/** A tela inicial: a saudação, o Pip, a sequência de dias e um cartão de cada área registrada. */
export function Inicio() {
  const registry = useRegistry()
  const snapshot = useSnapshot()
  const session = useSession()
  const now = new Date()

  const pip: { mood: PipMood; key: string } = snapshot.streak.activeToday
    ? { mood: 'feliz', key: 'inicio.pip.activeToday' }
    : snapshot.streak.best > 0
      ? { mood: 'piscando', key: 'inicio.pip.comeBack' }
      : { mood: 'feliz', key: 'inicio.pip.welcome' }

  const main = registry.homeCards.filter((card) => card.order < MAIN_UNTIL)
  const more = registry.homeCards.filter((card) => card.order >= MAIN_UNTIL)

  return (
    <>
      <PageHeader
        title={t(greetingKey(now.getHours()))}
        subtitle={todayLine(now)}
        lead={
          <span className="amk">
            <Mark />
          </span>
        }
        trailing={
          <UiLink className="av" to="/app/ajustes" aria-label={t('inicio.settings')}>
            {session.user ? session.user.email.slice(0, 1).toUpperCase() : <Icon name="pawn" />}
          </UiLink>
        }
      />
      <PipSay mood={pip.mood}>{t(pip.key)}</PipSay>
      <div className="home-grid">
        <StreakCard snapshot={snapshot} />
        <div className="panel home-main">
          {main.map(({ id, order, Component }) => (
            <Component key={`${id}:${order}`} />
          ))}
        </div>
        <div className="panel home-more">
          {more.map(({ id, order, Component }) => (
            <Component key={`${id}:${order}`} />
          ))}
        </div>
      </div>
    </>
  )
}
