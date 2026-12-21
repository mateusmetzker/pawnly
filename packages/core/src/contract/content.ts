import { z } from 'zod'
import { ColorSchema, ContentIdSchema, UciSchema } from './primitives'

/**
 * Formato do conteúdo (lições, aberturas, quebra-cabeças), igual no arquivo
 * JSON de `packages/content` e na resposta da API. As regras que dependem de
 * xadrez (FEN legal, lance legal, metas da v1) ficam nos validadores de
 * `packages/content`.
 */

export const TRAIL_LEVEL_IDS = ['iniciante', 'intermediario', 'avancado'] as const
export const TrailLevelIdSchema = z.enum(TRAIL_LEVEL_IDS).meta({ id: 'TrailLevelId' })
export type TrailLevelId = z.infer<typeof TrailLevelIdSchema>

export const LESSON_LIMITS = { minSteps: 3, maxSteps: 8, instruction: 240, hint: 140, success: 100 } as const

export const TrailSchema = z
  .strictObject({
    levels: z.array(
      z.strictObject({
        id: TrailLevelIdSchema,
        title: z.string().min(1).max(60),
        /** Ids das lições, na ordem da trilha. */
        lessons: z.array(ContentIdSchema),
      }),
    ),
  })
  .meta({ id: 'Trail' })
export type Trail = z.infer<typeof TrailSchema>

export const LessonStepSchema = z
  .strictObject({
    /** Posição do passo, FEN completo e legal. */
    fen: z.string().min(1).max(100),
    instruction: z.string().min(1).max(LESSON_LIMITS.instruction),
    /** Lances que concluem o passo, em UCI. Todos são legais em `fen`. */
    expected: z.array(UciSchema).min(1).max(8),
    /** Dica mostrada quando o lance não é o esperado (LES-04). */
    hint: z.string().min(1).max(LESSON_LIMITS.hint),
    /** Frase do Pip no acerto (MAS-03). */
    success: z.string().min(1).max(LESSON_LIMITS.success),
  })
  .meta({ id: 'LessonStep' })
export type LessonStep = z.infer<typeof LessonStepSchema>

export const LessonSchema = z
  .strictObject({
    id: ContentIdSchema,
    title: z.string().min(1).max(60),
    minutes: z.number().int().min(1).max(60),
    /** Nome de um ícone do kit, sem o prefixo `i-`. */
    icon: z.string().regex(/^[a-z0-9-]{1,32}$/),
    steps: z.array(LessonStepSchema).min(1).max(LESSON_LIMITS.maxSteps),
  })
  .meta({ id: 'Lesson' })
export type Lesson = z.infer<typeof LessonSchema>

export const OPENING_LIMITS = { why: 280, tip: 80, minKeyIdeas: 2, maxKeyIdeas: 4 } as const

export const OpeningMoveSchema = z
  .strictObject({
    /** Lance em SAN inglês (N, B, R, Q, K). A tela mostra com letras PT-BR. */
    san: z.string().min(2).max(10),
    /** A explicação mora no mesmo nó do lance (N5). */
    why: z.string().min(1).max(OPENING_LIMITS.why),
  })
  .meta({ id: 'OpeningMove' })
export type OpeningMove = z.infer<typeof OpeningMoveSchema>

export const OpeningVariationSchema = z
  .strictObject({
    id: ContentIdSchema,
    name: z.string().min(1).max(60),
    weight: z.number().positive().max(100),
    /** O que a variação tem de especial, para a frase do Pip (MAS-05). */
    tip: z.string().min(1).max(OPENING_LIMITS.tip),
    keyIdeas: z.array(z.string().min(1).max(200)).min(OPENING_LIMITS.minKeyIdeas).max(OPENING_LIMITS.maxKeyIdeas),
    /** Quem revisou a linha com os textos (OPN-09). */
    reviewedBy: z.string().min(1).max(80),
    /** Todos os lances, dos dois lados, desde a posição inicial. */
    line: z.array(OpeningMoveSchema).min(2).max(80),
  })
  .meta({ id: 'OpeningVariation' })
export type OpeningVariation = z.infer<typeof OpeningVariationSchema>

export const OpeningSchema = z
  .strictObject({
    id: ContentIdSchema,
    name: z.string().min(1).max(60),
    /** A cor que a pessoa treina. */
    color: ColorSchema,
    level: z.string().min(1).max(40),
    summary: z.string().min(1).max(400),
    variations: z.array(OpeningVariationSchema).min(1).max(12),
  })
  .meta({ id: 'Opening' })
export type Opening = z.infer<typeof OpeningSchema>

export const PuzzleSchema = z
  .strictObject({
    id: ContentIdSchema,
    /** A posição que a pessoa vê, já com o lance do adversário aplicado. */
    fen: z.string().min(1).max(100),
    /** O lance do adversário que levou a `fen`. */
    lastMove: UciSchema,
    /** Alterna pessoa, adversário, pessoa. */
    solution: z.array(UciSchema).min(1).max(20),
    rating: z.number().int().min(0).max(4000),
    goal: z.strictObject({ type: z.literal('mate'), moves: z.number().int().min(1).max(5) }).nullable(),
    themes: z.array(z.string().min(1).max(40)).max(30),
    source: z.literal('lichess'),
    sourceUrl: z.string().min(1).max(200),
    license: z.literal('CC0-1.0'),
  })
  .meta({ id: 'Puzzle' })
export type Puzzle = z.infer<typeof PuzzleSchema>
