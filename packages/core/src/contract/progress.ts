import { z } from 'zod'
import { ReviewKeySchema } from './events'
import { ContentIdSchema, LocalDateSchema, UciSchema } from './primitives'

/** Rating inicial de quebra-cabeças (PUZ-05) e teto. */
export const INITIAL_PUZZLE_RATING = 600
export const MAX_PUZZLE_RATING = 2000
/** Quantos `gameId` o estado lembra para não contar a mesma partida duas vezes. */
export const FINISHED_GAMES_KEPT = 50

/** Quantas posições ficam abertas para revisão; passando disso sai a de prazo mais antigo. */
export const REVIEW_KEPT = 50

export const ReviewItemSchema = z
  .strictObject({
    source: z.enum(['lesson', 'puzzle']),
    refId: ContentIdSchema,
    fen: z.string(),
    expected: z.array(UciSchema),
    /** 0: acabou de errar; 1: já acertou uma revisão. */
    box: z.number().int().min(0).max(1),
    due: LocalDateSchema,
  })
  .meta({ id: 'ReviewItem' })
export type ReviewItem = z.infer<typeof ReviewItemSchema>

/** O que a pessoa marcou no roteiro: as metas feitas à mão e o rating declarado. */
export const RoadmapStateSchema = z.strictObject({
  goals: z.array(ContentIdSchema),
  rating: z.number().int().min(1).max(3000).nullable(),
})

export const PuzzleOutcomeSchema = z.enum(['clean', 'retry', 'help']).meta({ id: 'PuzzleOutcome' })
export type PuzzleOutcome = z.infer<typeof PuzzleOutcomeSchema>

/**
 * Resultado do fold do log de eventos. Não depende de "hoje" nem do conteúdo:
 * dois aparelhos com os mesmos eventos chegam ao mesmo estado.
 */
export const ProgressStateSchema = z
  .strictObject({
    schema: z.literal(1),
    /** Quantos eventos entraram no fold. */
    events: z.number().int().min(0),
    /** Dias com atividade: únicos e em ordem. */
    activeDates: z.array(LocalDateSchema),
    lessons: z.record(ContentIdSchema, z.strictObject({ step: z.number().int().min(0), done: z.boolean() })),
    puzzles: z.strictObject({
      rating: z.number().int().min(0).max(MAX_PUZZLE_RATING),
      solved: z.record(ContentIdSchema, PuzzleOutcomeSchema),
      gainByDate: z.record(LocalDateSchema, z.number().int().min(0)),
      last: z.strictObject({ puzzleId: ContentIdSchema, delta: z.number().int().min(0) }).nullable(),
    }),
    openings: z.record(
      ContentIdSchema,
      z.strictObject({ seen: z.array(ContentIdSchema), last: ContentIdSchema.nullable() }),
    ),
    games: z.strictObject({
      played: z.number().int().min(0),
      wins: z.number().int().min(0),
      draws: z.number().int().min(0),
      losses: z.number().int().min(0),
      /** Os últimos `FINISHED_GAMES_KEPT` gameId, do mais antigo ao mais novo. */
      finished: z.array(z.string()).max(FINISHED_GAMES_KEPT),
    }),
    // Estado guardado antes da revisão e do lance do dia não tem os dois campos.
    review: z.record(ReviewKeySchema, ReviewItemSchema).default({}),
    daily: z.strictObject({ last: LocalDateSchema.nullable() }).default({ last: null }),
    roadmap: RoadmapStateSchema.default({ goals: [], rating: null }),
  })
  .meta({ id: 'ProgressState', description: 'Estado derivado do log de eventos' })
export type ProgressState = z.infer<typeof ProgressStateSchema>

export function emptyProgressState(): ProgressState {
  return {
    schema: 1,
    events: 0,
    activeDates: [],
    lessons: {},
    puzzles: { rating: INITIAL_PUZZLE_RATING, solved: {}, gainByDate: {}, last: null },
    openings: {},
    games: { played: 0, wins: 0, draws: 0, losses: 0, finished: [] },
    review: {},
    daily: { last: null },
    roadmap: { goals: [], rating: null },
  }
}
