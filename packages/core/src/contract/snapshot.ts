import { z } from 'zod'
import { ContentIdSchema, LocalDateSchema } from './primitives'
import { RoadmapStateSchema } from './progress'

export const LessonStateSchema = z.enum(['locked', 'available', 'done']).meta({ id: 'LessonState' })
export type LessonState = z.infer<typeof LessonStateSchema>

export const LessonItemSchema = z.strictObject({
  state: LessonStateSchema,
  /** Passo em que a lição recomeça (LES-07). */
  step: z.number().int().min(0),
  /** A lição que precisa ser concluída antes, quando `state` é `locked` (LES-06). */
  requires: ContentIdSchema.nullable(),
})
export type LessonItem = z.infer<typeof LessonItemSchema>

/** O que as telas da web e o app Flutter leem. Calculado de `ProgressState`, de "hoje" e do conteúdo atual. */
export const SnapshotSchema = z
  .strictObject({
    schema: z.literal(1),
    today: LocalDateSchema,
    streak: z.strictObject({
      current: z.number().int().min(0),
      best: z.number().int().min(0),
      activeToday: z.boolean(),
    }),
    /** 7 dias, de segunda a domingo, da semana de `today`. */
    week: z.array(z.strictObject({ date: LocalDateSchema, active: z.boolean(), today: z.boolean() })).length(7),
    /** 35 dias, do mais antigo até `today`. */
    calendar: z.array(z.strictObject({ date: LocalDateSchema, active: z.boolean() })).length(35),
    /** Nível da pessoa, de 1 a 8 (DA-02). */
    level: z.number().int().min(1).max(8),
    lessons: z.strictObject({
      done: z.number().int().min(0),
      total: z.number().int().min(0),
      /** A primeira lição disponível na ordem da trilha, ou `null` com tudo concluído. */
      next: ContentIdSchema.nullable(),
      levels: z.array(
        z.strictObject({
          id: z.string(),
          done: z.number().int().min(0),
          total: z.number().int().min(0),
          complete: z.boolean(),
        }),
      ),
      items: z.record(ContentIdSchema, LessonItemSchema),
    }),
    puzzles: z.strictObject({
      rating: z.number().int(),
      solved: z.number().int().min(0),
      weekGain: z.number().int().min(0),
      last: z.strictObject({ puzzleId: ContentIdSchema, delta: z.number().int().min(0) }).nullable(),
      solvedIds: z.array(ContentIdSchema),
    }),
    openings: z.strictObject({
      seen: z.number().int().min(0),
      total: z.number().int().min(0),
      items: z.record(
        ContentIdSchema,
        z.strictObject({
          seen: z.array(ContentIdSchema),
          total: z.number().int().min(0),
          last: ContentIdSchema.nullable(),
        }),
      ),
    }),
    /** As posições em revisão, das que vencem primeiro às que vencem depois. */
    review: z
      .array(
        z.strictObject({
          key: z.string(),
          source: z.enum(['lesson', 'puzzle']),
          refId: ContentIdSchema,
          fen: z.string(),
          expected: z.array(z.string()),
          box: z.number().int().min(0),
          due: LocalDateSchema,
        }),
      )
      .default([]),
    /** O lance do dia de `today` já foi resolvido. */
    daily: z.strictObject({ done: z.boolean() }).default({ done: false }),
    roadmap: RoadmapStateSchema.default({ goals: [], rating: null }),
    games: z.strictObject({
      played: z.number().int().min(0),
      wins: z.number().int().min(0),
      draws: z.number().int().min(0),
      losses: z.number().int().min(0),
    }),
  })
  .meta({ id: 'Snapshot', description: 'Progresso pronto para a tela' })
export type Snapshot = z.infer<typeof SnapshotSchema>

/** Comemoração que a tela mostra com o Pip vitória (MAS-06). */
export type Celebration = { kind: 'level_up'; level: number } | { kind: 'trail_level_done'; levelId: string }
