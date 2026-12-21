import { type EventKind, type EventPayload, type PawnlyEventOf, validateEvent } from '../contract/events'
import { type Rng, uuidV4 } from '../random'
import { localDateOf, normalizeTz } from './dates'

export interface EventContext {
  /** O instante em que a atividade terminou. */
  now: Date | number
  /** O fuso do aparelho. */
  tz: string
  random: Rng
}

/**
 * Cria um evento de progresso. O dia (`localDate`) é o do fuso do aparelho no
 * instante `now` e nunca mais é recalculado (PRG-01, N2).
 */
export function newEvent<K extends EventKind>(kind: K, payload: EventPayload<K>, ctx: EventContext): PawnlyEventOf<K> {
  const instant = ctx.now instanceof Date ? ctx.now : new Date(ctx.now)
  const tz = normalizeTz(ctx.tz)
  const event = {
    id: uuidV4(ctx.random),
    kind,
    payload,
    occurredAt: instant.toISOString(),
    localDate: localDateOf(instant, tz),
    tz,
  }
  const checked = validateEvent(event)
  if (!checked.ok) throw new Error(`newEvent: payload inválido para ${kind}`)
  return checked.event as PawnlyEventOf<K>
}
