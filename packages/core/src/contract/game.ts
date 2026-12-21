import { z } from 'zod'
import { ColorSchema, InstantSchema, UciSchema, UuidSchema } from './primitives'

export const MAX_GAME_PLIES = 1000

/**
 * Partida contra o computador: documento de estado em que a cópia mais nova
 * vence. A posição nunca é guardada: é refeita passando `moves` por `tryMove`.
 */
export const GameDocSchema = z
  .strictObject({
    gameId: UuidSchema,
    status: z.enum(['in_progress', 'finished']),
    level: z.number().int().min(1).max(8),
    humanColor: ColorSchema,
    allowTakeback: z.boolean(),
    /** UCI desde a posição inicial. */
    moves: z.array(UciSchema).max(MAX_GAME_PLIES),
    /** Relógio do aparelho. */
    updatedAt: InstantSchema,
  })
  .meta({ id: 'GameDoc', description: 'Partida contra o computador' })
export type GameDoc = z.infer<typeof GameDocSchema>
