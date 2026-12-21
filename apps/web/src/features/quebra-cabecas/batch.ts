import {
  BATCH_REFILL_BELOW,
  nextFromBatch,
  PUZZLE_BATCH,
  PUZZLE_EXCLUDE_MAX,
  type Puzzle,
  PuzzleSchema,
  usefulInBatch,
} from '@pawnly/core'
import { z } from 'zod'
import { ApiError, callApi, ROUTES } from '../../lib/api'
import { kv } from '../../lib/store'

/**
 * O lote de quebra-cabeças guardado no aparelho (Q-D): até 20, baixados de
 * `/v1/puzzles/next` e usados também sem rede. É uma fila: o resolvido sai e o
 * pulado vai para o fim. Quem escolhe o próximo é o core (`nextFromBatch`).
 */

const KEY = 'puzzleBatch'

async function readBatch(): Promise<Puzzle[]> {
  const parsed = PuzzleSchema.array().safeParse(await kv.get(KEY))
  return parsed.success ? parsed.data : []
}

export type NextPuzzle =
  | { kind: 'puzzle'; puzzle: Puzzle }
  /** Sem quebra-cabeça baixado que sirva e sem rede para baixar (MAS-08). */
  | { kind: 'offline' }
  /** O servidor respondeu e não há quebra-cabeça para este rating. */
  | { kind: 'none' }
  /** A busca falhou por outro motivo. */
  | { kind: 'error' }

function isOffline(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  return error instanceof ApiError && error.code === 'network'
}

/**
 * O próximo quebra-cabeça para o rating da pessoa (PUZ-05). Com menos de 5
 * úteis no lote, busca outro mandando os já resolvidos em `exclude`; se a
 * busca falhar, segue com o que está guardado.
 */
export async function nextPuzzle(rating: number, solvedIds: readonly string[]): Promise<NextPuzzle> {
  let batch = await readBatch()
  let failure: unknown = null
  if (usefulInBatch(batch, rating, solvedIds) < BATCH_REFILL_BELOW) {
    try {
      const exclude = solvedIds.slice(-PUZZLE_EXCLUDE_MAX).join(',')
      const fresh = await callApi(ROUTES.puzzlesNext, {
        query: exclude === '' ? { rating, count: PUZZLE_BATCH } : { rating, count: PUZZLE_BATCH, exclude },
      })
      batch = fresh.puzzles
      await kv.set(KEY, batch)
    } catch (error) {
      failure = error
    }
  }
  const puzzle = nextFromBatch(batch, rating, solvedIds)
  if (puzzle) return { kind: 'puzzle', puzzle }
  if (failure === null) return { kind: 'none' }
  return isOffline(failure) ? { kind: 'offline' } : { kind: 'error' }
}

/** O quebra-cabeça foi resolvido: sai do lote. */
export async function dropFromBatch(id: string): Promise<void> {
  const batch = await readBatch()
  await kv.set(
    KEY,
    batch.filter((puzzle) => puzzle.id !== id),
  )
}

/** A pessoa pulou o quebra-cabeça: ele vai para o fim da fila e volta depois. */
export async function sendToBack(id: string): Promise<void> {
  const batch = await readBatch()
  const skipped = batch.find((puzzle) => puzzle.id === id)
  if (!skipped) return
  await kv.set(KEY, [...batch.filter((puzzle) => puzzle.id !== id), skipped])
}

/**
 * A ajuda usada num quebra-cabeça ainda aberto: erros (PUZ-03) e dica (PUZ-04).
 * Fica no aparelho até ele ser resolvido, para reabrir a tela não apagar. Uma
 * chave por quebra-cabeça: gravar não lê antes, então dois lances seguidos não se perdem.
 */
const HelpSchema = z.object({ misses: z.number().int().min(0), hintUsed: z.boolean() })
export type Help = z.infer<typeof HelpSchema>

const helpKey = (id: string) => `puzzleHelp:${id}`

export async function readHelp(id: string): Promise<Help | null> {
  const parsed = HelpSchema.safeParse(await kv.get(helpKey(id)))
  return parsed.success ? parsed.data : null
}

export function saveHelp(id: string, { misses, hintUsed }: Help): Promise<void> {
  return kv.set(helpKey(id), { misses, hintUsed })
}

export function clearHelp(id: string): Promise<void> {
  return kv.set(helpKey(id), null)
}
