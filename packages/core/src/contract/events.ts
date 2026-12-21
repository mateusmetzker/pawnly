import { z } from 'zod'
import { ContentIdSchema, InstantSchema, LocalDateSchema, TzSchema, UuidSchema } from './primitives'

/**
 * Eventos de progresso. Todo progresso é um evento gravado primeiro no
 * aparelho; o estado é sempre derivado do log (design, T-02).
 */
export const EVENT_KINDS = [
  'lesson.step_done',
  'lesson.completed',
  'puzzle.solved',
  'opening.training_started',
  'opening.line_completed',
  'game.finished',
] as const
export const EventKindSchema = z.enum(EVENT_KINDS).meta({ id: 'EventKind' })
export type EventKind = z.infer<typeof EventKindSchema>

/** Os eventos que contam o dia como ativo (PRG-01). */
export const DAY_COUNTING_KINDS: ReadonlySet<EventKind> = new Set([
  'lesson.completed',
  'puzzle.solved',
  'opening.line_completed',
  'game.finished',
])

export const GAME_RESULTS = ['win', 'loss', 'draw'] as const
export const GameResultSchema = z.enum(GAME_RESULTS).meta({ id: 'GameResult' })
export type GameResult = z.infer<typeof GameResultSchema>

export const GAME_END_REASONS = [
  'checkmate',
  'stalemate',
  'threefold',
  'fifty_moves',
  'insufficient_material',
  'resignation',
] as const
export const GameEndReasonSchema = z.enum(GAME_END_REASONS).meta({ id: 'GameEndReason' })
export type GameEndReason = z.infer<typeof GameEndReasonSchema>

export const EventPayloadSchemas = {
  /** `step` é o índice do passo concluído, a partir de 0. */
  'lesson.step_done': z.strictObject({ lessonId: ContentIdSchema, step: z.number().int().min(0).max(63) }),
  'lesson.completed': z.strictObject({ lessonId: ContentIdSchema }),
  'puzzle.solved': z.strictObject({
    puzzleId: ContentIdSchema,
    puzzleRating: z.number().int().min(0).max(4000),
    misses: z.number().int().min(0).max(999),
    hintUsed: z.boolean(),
  }),
  'opening.training_started': z.strictObject({
    openingId: ContentIdSchema,
    variationId: ContentIdSchema,
    chosen: z.boolean(),
  }),
  'opening.line_completed': z.strictObject({ openingId: ContentIdSchema, variationId: ContentIdSchema }),
  /** `result` é do ponto de vista da pessoa. */
  'game.finished': z.strictObject({
    gameId: UuidSchema,
    level: z.number().int().min(1).max(8),
    color: z.enum(['white', 'black']),
    result: GameResultSchema,
    reason: GameEndReasonSchema,
    plies: z.number().int().min(0).max(1000),
  }),
} as const satisfies Record<EventKind, z.ZodType>

export type EventPayload<K extends EventKind = EventKind> = z.infer<(typeof EventPayloadSchemas)[K]>

const envelope = {
  id: UuidSchema,
  occurredAt: InstantSchema,
  /** O dia no fuso do aparelho quando a atividade terminou. O servidor nunca o recalcula. */
  localDate: LocalDateSchema,
  tz: TzSchema,
}

function eventOf<K extends EventKind>(kind: K) {
  return z.strictObject({ ...envelope, kind: z.literal(kind), payload: EventPayloadSchemas[kind] })
}

/** Payload maior que isto só acontece por erro e é recusado. */
export const MAX_PAYLOAD_BYTES = 2048

export const PawnlyEventSchema = z
  .discriminatedUnion('kind', [
    eventOf('lesson.step_done'),
    eventOf('lesson.completed'),
    eventOf('puzzle.solved'),
    eventOf('opening.training_started'),
    eventOf('opening.line_completed'),
    eventOf('game.finished'),
  ])
  .meta({ id: 'PawnlyEvent', description: 'Evento de progresso, gerado no aparelho' })
export type PawnlyEvent = z.infer<typeof PawnlyEventSchema>
export type PawnlyEventOf<K extends EventKind> = Extract<PawnlyEvent, { kind: K }>

const DAY_MS = 86_400_000

/** O `localDate` fica a no máximo 1 dia da data UTC de `occurredAt` (nenhum fuso se afasta mais que isso). */
export function hasPlausibleLocalDate(event: Pick<PawnlyEvent, 'occurredAt' | 'localDate'>): boolean {
  const utcDay = Date.parse(`${event.occurredAt.slice(0, 10)}T00:00:00.000Z`)
  const localDay = Date.parse(`${event.localDate}T00:00:00.000Z`)
  return Math.abs(localDay - utcDay) <= DAY_MS
}

export type EventValidation = { ok: true; event: PawnlyEvent } | { ok: false; code: 'invalid_event' }

/**
 * A regra única de aceitação de evento, usada pelo sync do servidor e pelo
 * aparelho: envelope e payload no schema, payload de até 2 KB e `localDate`
 * plausível. Qualquer outra coisa é `invalid_event`.
 */
export function validateEvent(input: unknown): EventValidation {
  const parsed = PawnlyEventSchema.safeParse(input)
  if (!parsed.success) return { ok: false, code: 'invalid_event' }
  if (JSON.stringify(parsed.data.payload).length > MAX_PAYLOAD_BYTES) return { ok: false, code: 'invalid_event' }
  if (!hasPlausibleLocalDate(parsed.data)) return { ok: false, code: 'invalid_event' }
  return { ok: true, event: parsed.data }
}
