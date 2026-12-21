import type { LocalDate } from '../contract/primitives'

const DAY_MS = 86_400_000

function toUtcMs(date: LocalDate): number {
  return Date.parse(`${date}T00:00:00.000Z`)
}

function fromUtcMs(ms: number): LocalDate {
  return new Date(ms).toISOString().slice(0, 10)
}

/** Soma dias a uma data de calendário. */
export function addDays(date: LocalDate, days: number): LocalDate {
  return fromUtcMs(toUtcMs(date) + days * DAY_MS)
}

/** Quantos dias de `from` até `to` (positivo se `to` vem depois). */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS)
}

/** Dia da semana: 0 é segunda, 6 é domingo. */
export function weekdayOf(date: LocalDate): number {
  return (new Date(toUtcMs(date)).getUTCDay() + 6) % 7
}

function isValidTz(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

/** O fuso como veio, ou `UTC` quando não é um fuso IANA conhecido. */
export function normalizeTz(tz: string | undefined | null): string {
  return tz && isValidTz(tz) ? tz : 'UTC'
}

/**
 * O dia do calendário em que um instante cai num fuso (PRG-01). Às 23:30 de
 * São Paulo o dia ainda é o de São Paulo, mesmo com o UTC já no dia seguinte.
 */
export function localDateOf(instant: Date | number | string, tz: string): LocalDate {
  const date = instant instanceof Date ? instant : new Date(instant)
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: normalizeTz(tz),
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const pick = (type: string): string => parts.find((part) => part.type === type)?.value ?? ''
  return `${pick('year')}-${pick('month')}-${pick('day')}`
}

/** Milissegundos até a próxima virada de dia no fuso. Usado para recalcular "hoje" na hora certa. */
export function msUntilNextLocalDay(now: Date | number, tz: string): number {
  const start = now instanceof Date ? now.getTime() : now
  const today = localDateOf(start, tz)
  // Procura a virada por bisseção: o dia local muda em algum ponto das próximas 26 horas.
  let low = start
  let high = start + 26 * 3_600_000
  while (high - low > 1000) {
    const mid = Math.floor((low + high) / 2)
    if (localDateOf(mid, tz) === today) low = mid
    else high = mid
  }
  return high - start
}
