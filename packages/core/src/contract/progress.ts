import { z } from 'zod'
import { ContentIdSchema, LocalDateSchema } from './primitives'

/** Rating inicial de quebra-cabeças (PUZ-05) e teto. */
export const INITIAL_PUZZLE_RATING = 600
export const MAX_PUZZLE_RATING = 2000
/** Quantos `gameId` o estado lembra para não contar a mesma partida duas vezes. */
export const FINISHED_GAMES_KEPT = 50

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
  }
}
