import { z } from 'zod'
import { PuzzleSchema, TrailLevelIdSchema } from './content'
import { GameDocSchema } from './game'
import { ColorSchema, ContentIdSchema, InstantSchema, TzSchema, UuidSchema } from './primitives'
import { ProgressStateSchema } from './progress'
import { SnapshotSchema } from './snapshot'

/**
 * Corpos e erros da API /v1 (design, "API /v1 contract"). Um contrato só para
 * a web, o PWA e o app Flutter. As rotas estão em `routes.ts`.
 */

export const ERROR_CODES = [
  'validation_error',
  'invalid_token',
  'invalid_credentials',
  'invalid_code',
  'signup_failed',
  'too_many_attempts',
  'not_found',
  'rate_limited',
  'unavailable',
  'internal',
  'not_implemented',
] as const
export const ErrorCodeSchema = z.enum(ERROR_CODES).meta({ id: 'ErrorCode' })
export type ErrorCode = z.infer<typeof ErrorCodeSchema>

/** Todo erro tem este corpo. `message` é para quem desenvolve, em inglês; a tela traduz pelo `code`. */
export const ErrorBodySchema = z
  .strictObject({
    error: z.strictObject({
      code: ErrorCodeSchema,
      message: z.string(),
      details: z.record(z.string(), z.unknown()).optional(),
    }),
  })
  .meta({ id: 'ErrorBody' })
export type ErrorBody = z.infer<typeof ErrorBodySchema>

/** Corpo de pedido de até 256 KB. */
export const MAX_BODY_BYTES = 256 * 1024

// ---- saúde ----

export const HealthResponseSchema = z
  .strictObject({ status: z.literal('ok'), db: z.literal('ok'), version: z.string() })
  .meta({ id: 'HealthResponse' })
export type HealthResponse = z.infer<typeof HealthResponseSchema>

// ---- conteúdo ----

export const TrailViewSchema = z
  .strictObject({
    levels: z.array(
      z.strictObject({
        id: TrailLevelIdSchema,
        title: z.string(),
        lessons: z.array(
          z.strictObject({
            id: ContentIdSchema,
            title: z.string(),
            minutes: z.number().int(),
            icon: z.string(),
            /** Quantos passos a lição tem. */
            steps: z.number().int().min(0),
          }),
        ),
      }),
    ),
  })
  .meta({ id: 'TrailView', description: 'A trilha com o resumo de cada lição, na ordem do conteúdo' })
export type TrailView = z.infer<typeof TrailViewSchema>

export const LessonParamsSchema = z.strictObject({ id: ContentIdSchema })

export const OpeningListSchema = z
  .strictObject({
    openings: z.array(
      z.strictObject({
        id: ContentIdSchema,
        name: z.string(),
        color: ColorSchema,
        level: z.string(),
        variations: z.array(z.strictObject({ id: ContentIdSchema, name: z.string() })),
      }),
    ),
  })
  .meta({ id: 'OpeningList' })
export type OpeningList = z.infer<typeof OpeningListSchema>

export const OpeningParamsSchema = z.strictObject({ id: ContentIdSchema })

// ---- quebra-cabeças ----

export const PUZZLE_BATCH = 20
export const PUZZLE_EXCLUDE_MAX = 200
export const PUZZLE_WINDOW = 100

/** `exclude` é uma lista de ids separados por vírgula. */
export function parseExclude(exclude: string | undefined): string[] {
  if (exclude === undefined || exclude === '') return []
  return exclude.split(',')
}

export const PuzzlesNextQuerySchema = z.strictObject({
  rating: z.coerce.number().int().min(600).max(2000),
  count: z.coerce.number().int().min(1).max(PUZZLE_BATCH).default(PUZZLE_BATCH),
  exclude: z
    .string()
    .max(PUZZLE_EXCLUDE_MAX * 65)
    .refine((value) => {
      const ids = parseExclude(value)
      return ids.length <= PUZZLE_EXCLUDE_MAX && ids.every((id) => ContentIdSchema.safeParse(id).success)
    }, 'exclude takes up to 200 content ids separated by commas')
    .optional(),
})
export type PuzzlesNextQuery = z.infer<typeof PuzzlesNextQuerySchema>

export const PuzzlesNextResponseSchema = z
  .strictObject({ puzzles: z.array(PuzzleSchema) })
  .meta({ id: 'PuzzlesNextResponse' })
export type PuzzlesNextResponse = z.infer<typeof PuzzlesNextResponseSchema>

// ---- contas ----

export const EMAIL_MAX = 254
export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 128

export const EmailSchema = z.string().max(EMAIL_MAX).pipe(z.email())
export const PasswordSchema = z.string().min(PASSWORD_MIN).max(PASSWORD_MAX)

export const SessionUserSchema = z.strictObject({ id: UuidSchema, email: z.string() }).meta({ id: 'SessionUser' })
export type SessionUser = z.infer<typeof SessionUserSchema>

/** O token é opaco, vale 30 dias e vai em `Authorization: Bearer`. */
export const SessionSchema = z
  .strictObject({ token: z.string(), expiresAt: InstantSchema, user: SessionUserSchema })
  .meta({ id: 'Session' })
export type Session = z.infer<typeof SessionSchema>

export const ProvidersResponseSchema = z.strictObject({ google: z.boolean() }).meta({ id: 'ProvidersResponse' })
export type ProvidersResponse = z.infer<typeof ProvidersResponseSchema>

/** `age13: true` é obrigatório: "Tenho 13 anos ou mais" (DA-05). */
export const SignupBodySchema = z
  .strictObject({ email: EmailSchema, password: PasswordSchema, age13: z.literal(true) })
  .meta({ id: 'SignupBody' })
export type SignupBody = z.infer<typeof SignupBodySchema>

export const LoginBodySchema = z
  .strictObject({ email: z.string().min(1).max(EMAIL_MAX), password: z.string().min(1).max(PASSWORD_MAX) })
  .meta({ id: 'LoginBody' })
export type LoginBody = z.infer<typeof LoginBodySchema>

export const GoogleStartQuerySchema = z.strictObject({
  age13: z.enum(['0', '1']).default('0'),
  /** Caminho interno para onde voltar. */
  returnTo: z
    .string()
    .max(200)
    .regex(/^\/(?!\/)[A-Za-z0-9\-._~/?=&%]*$/)
    .default('/app'),
})
export type GoogleStartQuery = z.infer<typeof GoogleStartQuerySchema>

export const GoogleCallbackQuerySchema = z.looseObject({
  code: z.string().max(2048).optional(),
  state: z.string().max(512).optional(),
  error: z.string().max(200).optional(),
})
export type GoogleCallbackQuery = z.infer<typeof GoogleCallbackQuerySchema>

export const GoogleFinishBodySchema = z
  .strictObject({ code: z.string().min(1).max(512) })
  .meta({ id: 'GoogleFinishBody' })
export type GoogleFinishBody = z.infer<typeof GoogleFinishBodySchema>

export const GoogleFinishResponseSchema = z
  .strictObject({ token: z.string(), expiresAt: InstantSchema, user: SessionUserSchema, created: z.boolean() })
  .meta({ id: 'GoogleFinishResponse' })
export type GoogleFinishResponse = z.infer<typeof GoogleFinishResponseSchema>

export const MeResponseSchema = z
  .strictObject({
    user: z.strictObject({
      id: UuidSchema,
      email: z.string(),
      createdAt: InstantSchema,
      hasPassword: z.boolean(),
      google: z.boolean(),
    }),
  })
  .meta({ id: 'MeResponse' })
export type MeResponse = z.infer<typeof MeResponseSchema>

/** Conta que já tem senha exige `currentPassword`; conta só Google define a primeira sem ele (DA-10). */
export const PasswordBodySchema = z
  .strictObject({ password: PasswordSchema, currentPassword: z.string().min(1).max(PASSWORD_MAX).optional() })
  .meta({ id: 'PasswordBody' })
export type PasswordBody = z.infer<typeof PasswordBodySchema>

export const DeleteMeBodySchema = z.strictObject({ confirm: z.literal(true) }).meta({ id: 'DeleteMeBody' })
export type DeleteMeBody = z.infer<typeof DeleteMeBodySchema>

// ---- sync e partida ----

export const SYNC_MAX_EVENTS = 200

/**
 * O lote do sync. O corpo só exige que cada item tenha `id`: o resto de cada
 * evento é conferido um a um por `validateEvent`, e o que falha volta em
 * `rejected` sem derrubar os outros.
 */
export const SyncBodySchema = z
  .strictObject({
    tz: TzSchema,
    events: z
      .array(z.looseObject({ id: UuidSchema }).meta({ description: 'PawnlyEvent; cada um é validado à parte' }))
      .max(SYNC_MAX_EVENTS),
  })
  .meta({ id: 'SyncBody' })
export type SyncBody = z.infer<typeof SyncBodySchema>

export const SyncResponseSchema = z
  .strictObject({
    /** Ids gravados agora e os que o servidor já tinha. */
    accepted: z.array(UuidSchema),
    rejected: z.array(z.strictObject({ id: UuidSchema, code: z.literal('invalid_event') })),
    state: ProgressStateSchema,
    snapshot: SnapshotSchema,
  })
  .meta({ id: 'SyncResponse' })
export type SyncResponse = z.infer<typeof SyncResponseSchema>

export const GameResponseSchema = z.strictObject({ game: GameDocSchema.nullable() }).meta({ id: 'GameResponse' })
export type GameResponse = z.infer<typeof GameResponseSchema>

/** `applied` diz se o documento enviado foi gravado; `game` é o que ficou guardado. */
export const GamePutResponseSchema = z
  .strictObject({ game: GameDocSchema, applied: z.boolean() })
  .meta({ id: 'GamePutResponse' })
export type GamePutResponse = z.infer<typeof GamePutResponseSchema>
