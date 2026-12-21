import { toTrailView } from '@pawnly/content'
import {
  buildSnapshot,
  foldEvents,
  localDateOf,
  normalizeTz,
  type PawnlyEvent,
  ROUTES,
  type SyncResponse,
  validateEvent,
} from '@pawnly/core'
import type { FastifyInstance } from 'fastify'
import { type Db, dbErrorInfo } from '../../db'
import { AppError } from '../../plugins/errors'
import { defineRoute } from '../../plugins/routes'

const FOREIGN_KEY_VIOLATION = '23503'

interface EventRow {
  id: string
  kind: string
  payload: unknown
  occurred_at: Date
  local_date: string
  tz: string
}

/**
 * Grava os eventos da conta e devolve o log inteiro dela, em ordem. A chave
 * `(user_id, id)` com `ON CONFLICT DO NOTHING` é a idempotência do sync: o
 * mesmo evento enviado de novo não entra duas vezes (PRG-06, N2).
 */
async function storeAndReadEvents(
  db: Db,
  userId: string,
  events: readonly PawnlyEvent[],
  now: Date,
): Promise<unknown[]> {
  return db.transaction(async (tx) => {
    if (events.length > 0) {
      await tx.query(
        `INSERT INTO events (user_id, id, kind, payload, occurred_at, local_date, tz, received_at)
         SELECT $1, e.id, e.kind, e.payload, e."occurredAt", e."localDate", e.tz, $3
         FROM jsonb_to_recordset($2::jsonb)
           AS e(id uuid, kind text, payload jsonb, "occurredAt" timestamptz, "localDate" date, tz text)
         ON CONFLICT (user_id, id) DO NOTHING`,
        [userId, JSON.stringify(events), now.toISOString()],
      )
    }
    const { rows } = await tx.query<EventRow>(
      'SELECT id, kind, payload, occurred_at, local_date, tz FROM events WHERE user_id = $1 ORDER BY occurred_at, id',
      [userId],
    )
    // O dia de cada atividade é o `local_date` que o aparelho gravou: sai do banco como entrou.
    return rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      payload: row.payload,
      occurredAt: row.occurred_at.toISOString(),
      localDate: row.local_date,
      tz: row.tz,
    }))
  })
}

/**
 * Sync de eventos de progresso (PRG-05, PRG-06). O servidor não guarda
 * projeção: a cada pedido grava os eventos novos e recalcula o estado do log
 * inteiro da conta, com as mesmas funções do core que o aparelho usa. Um
 * pedido sem eventos é a leitura do progresso.
 */
export default async function syncRoutes(app: FastifyInstance): Promise<void> {
  const { db, clock, content } = app.deps
  const trail = toTrailView(content)

  defineRoute(app, ROUTES.sync, async (request): Promise<SyncResponse> => {
    if (!request.user) throw new AppError(401, 'invalid_token', 'missing, invalid or expired token')
    const userId = request.user.id

    // Cada evento é conferido à parte: o que não vale volta em `rejected` e os outros seguem.
    const valid = new Map<string, PawnlyEvent>()
    const rejected = new Map<string, { id: string; code: 'invalid_event' }>()
    for (const raw of request.body.events) {
      if (valid.has(raw.id) || rejected.has(raw.id)) continue
      const checked = validateEvent(raw)
      if (checked.ok) valid.set(raw.id, checked.event)
      else rejected.set(raw.id, { id: raw.id, code: checked.code })
    }

    const now = clock()
    let log: unknown[]
    try {
      log = await storeAndReadEvents(db, userId, [...valid.values()], now)
    } catch (error) {
      // A conta foi excluída entre a guarda e a gravação.
      if (dbErrorInfo(error).code === FOREIGN_KEY_VIOLATION) {
        throw new AppError(401, 'invalid_token', 'missing, invalid or expired token')
      }
      throw error
    }

    const state = foldEvents(log)
    // "Hoje" é o dia no fuso de quem pediu; fuso desconhecido vira UTC.
    const today = localDateOf(now, normalizeTz(request.body.tz))
    return {
      accepted: [...valid.keys()],
      rejected: [...rejected.values()],
      state,
      snapshot: buildSnapshot(state, { today, trail, openings: content.openings }),
    }
  })
}
