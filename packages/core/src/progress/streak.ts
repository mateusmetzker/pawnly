import type { LocalDate } from '../contract/primitives'
import { addDays, daysBetween, weekdayOf } from './dates'

export interface Streak {
  current: number
  best: number
  activeToday: boolean
}

/**
 * Sequência de dias (PRG-02, PRG-03, Q-C). `activeDates` são os dias com pelo
 * menos uma atividade. A sequência termina hoje, se hoje já teve atividade,
 * ou ontem: assim ela não zera antes de o dia acabar. Um dia inteiro sem
 * atividade zera na próxima abertura, porque `today` muda.
 *
 * `ref = max(today, última data ativa)`: uma data adiantada pelo relógio do
 * aparelho não quebra a sequência.
 */
export function streakOn(activeDates: readonly LocalDate[], today: LocalDate): Streak {
  const active = new Set(activeDates)
  const sorted = [...active].sort()
  const last = sorted[sorted.length - 1]

  let best = 0
  let run = 0
  let previous: LocalDate | undefined
  for (const date of sorted) {
    run = previous !== undefined && daysBetween(previous, date) === 1 ? run + 1 : 1
    if (run > best) best = run
    previous = date
  }

  const ref = last !== undefined && last > today ? last : today
  const anchor = active.has(ref) ? ref : addDays(ref, -1)
  let current = 0
  for (let day = anchor; active.has(day); day = addDays(day, -1)) current++

  return { current, best, activeToday: active.has(today) }
}

export interface WeekDay {
  date: LocalDate
  active: boolean
  today: boolean
}

/** Os 7 dias da semana de `today`, de segunda a domingo. */
export function weekOf(activeDates: readonly LocalDate[], today: LocalDate): WeekDay[] {
  const active = new Set(activeDates)
  const monday = addDays(today, -weekdayOf(today))
  return Array.from({ length: 7 }, (_, index) => {
    const date = addDays(monday, index)
    return { date, active: active.has(date), today: date === today }
  })
}

export const CALENDAR_DAYS = 35

export interface CalendarDay {
  date: LocalDate
  active: boolean
}

/** Os últimos 35 dias, do mais antigo até `today`. */
export function calendarOf(activeDates: readonly LocalDate[], today: LocalDate): CalendarDay[] {
  const active = new Set(activeDates)
  return Array.from({ length: CALENDAR_DAYS }, (_, index) => {
    const date = addDays(today, index - (CALENDAR_DAYS - 1))
    return { date, active: active.has(date) }
  })
}
