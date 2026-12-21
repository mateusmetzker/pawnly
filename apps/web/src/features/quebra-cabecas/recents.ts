import { ContentIdSchema, LocalDateSchema, type Puzzle, PuzzleOutcomeSchema } from '@pawnly/core'
import { z } from 'zod'
import { kv } from '../../lib/store'

/**
 * Os últimos quebra-cabeças resolvidos neste aparelho, do mais novo ao mais
 * antigo: alimentam a lista "Recentes" e o gráfico do rating. Fica só no
 * aparelho, junto do lote; o progresso de verdade é o log de eventos.
 */

export const RECENT_MAX = 10
const KEY = 'puzzleRecent'

const RecentSchema = z.object({
  puzzleId: ContentIdSchema,
  /** "Mate em N", quando o quebra-cabeça tem objetivo. */
  mateIn: z.number().int().min(1).max(5).nullable(),
  themes: z.array(z.string()),
  outcome: PuzzleOutcomeSchema,
  delta: z.number().int().min(0),
  /** O rating depois deste quebra-cabeça. */
  rating: z.number().int(),
  localDate: LocalDateSchema,
})
export type Recent = z.infer<typeof RecentSchema>

export async function readRecents(): Promise<Recent[]> {
  const parsed = RecentSchema.array().safeParse(await kv.get(KEY))
  return parsed.success ? parsed.data.slice(0, RECENT_MAX) : []
}

export async function addRecent(
  puzzle: Puzzle,
  result: Pick<Recent, 'outcome' | 'delta' | 'rating' | 'localDate'>,
): Promise<Recent[]> {
  const entry: Recent = { puzzleId: puzzle.id, mateIn: puzzle.goal?.moves ?? null, themes: puzzle.themes, ...result }
  // Resolvido de novo (repetição), o quebra-cabeça sobe para o topo em vez de aparecer duas vezes.
  const others = (await readRecents()).filter((recent) => recent.puzzleId !== puzzle.id)
  const recents = [entry, ...others].slice(0, RECENT_MAX)
  await kv.set(KEY, recents)
  return recents
}
