import { z } from 'zod'

/** Dia no calendário da pessoa, `YYYY-MM-DD`. */
export const LocalDateSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/)
  .refine((value) => {
    const [y, m, d] = value.split('-').map(Number) as [number, number, number]
    const date = new Date(Date.UTC(y, m - 1, d))
    return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
  }, 'invalid calendar date')
  .meta({ id: 'LocalDate', description: 'Dia no calendário da pessoa, YYYY-MM-DD', examples: ['2026-12-20'] })
export type LocalDate = z.infer<typeof LocalDateSchema>

/** Instante em UTC com milissegundos, como `Date.prototype.toISOString` escreve. */
export const InstantSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
  .refine((value) => !Number.isNaN(Date.parse(value)), 'invalid instant')
  .meta({ id: 'Instant', description: 'ISO 8601 em UTC, com milissegundos', examples: ['2026-12-20T14:03:27.512Z'] })
export type Instant = z.infer<typeof InstantSchema>

/** UUID v4 em minúsculas. */
export const UuidSchema = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  .meta({ id: 'Uuid', description: 'UUID v4 em minúsculas' })
export type Uuid = z.infer<typeof UuidSchema>

/**
 * Id de conteúdo (lição, abertura, variação, quebra-cabeça): até 64 caracteres
 * de `[A-Za-z0-9_-]`. Os ids viram chave de objeto no estado, então nomes que
 * todo objeto já tem (`__proto__`, `constructor`, `toString`...) são recusados.
 */
export const ContentIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,64}$/)
  .refine((id) => !(id in Object.prototype), 'reserved name')
  .meta({ id: 'ContentId', description: 'Id de conteúdo: 1 a 64 caracteres de [A-Za-z0-9_-]' })
export type ContentId = z.infer<typeof ContentIdSchema>

/** Fuso IANA. Não é conferido aqui: fuso desconhecido vira `UTC` em `localDateOf`. */
export const TzSchema = z
  .string()
  .min(1)
  .max(64)
  .meta({ id: 'Tz', description: 'Fuso IANA', examples: ['America/Sao_Paulo'] })

/** Lance em UCI: origem, destino e a peça da promoção. */
export const UciSchema = z
  .string()
  .regex(/^[a-h][1-8][a-h][1-8][qrbn]?$/)
  .meta({ id: 'Uci', description: 'Lance em UCI', examples: ['g1f3', 'e7e8q'] })
export type Uci = z.infer<typeof UciSchema>

export const ColorSchema = z.enum(['white', 'black']).meta({ id: 'Color' })
export type Color = z.infer<typeof ColorSchema>
