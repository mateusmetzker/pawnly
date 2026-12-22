import { z } from 'zod'
import { ColorSchema, ContentIdSchema, LocalDateSchema, UciSchema } from './primitives'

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

/** O roteiro da aula animada (AUL-01): o que o Pip fala e o que acontece no tabuleiro em cada fala. */
export const AULA_LIMITS = { texto: 260 } as const

const SquareSchema = z.string().regex(/^[a-h][1-8]$/)

export const CenaSchema = z
  .strictObject({
    /** A cena começa quando a voz chega a este trecho do texto. */
    em: z.string().min(1).max(40),
    casas: z.array(SquareSchema).max(16).optional(),
    coluna: z
      .string()
      .regex(/^[a-h]$/)
      .optional(),
    fileira: z
      .string()
      .regex(/^[1-8]$/)
      .optional(),
    /** Seta de uma casa a outra. */
    seta: UciSchema.optional(),
    proibido: SquareSchema.optional(),
    /** Demonstração: uma sombra da peça faz o lance; a posição não muda. */
    mover: UciSchema.optional(),
    /** A casa mais a letra da peça em que o peão vira, como `e8Q`. */
    vira: z
      .string()
      .regex(/^[a-h][1-8][QRBN]$/)
      .optional(),
    /** Mostra o nome da casa. */
    nome: SquareSchema.optional(),
    pip: SquareSchema.optional(),
    aponta: SquareSchema.optional(),
    humor: z.enum(['aceno', 'festa', 'pensando', 'nao']).optional(),
  })
  .meta({ id: 'AulaCena' })
export type Cena = z.infer<typeof CenaSchema>

export const FalaSchema = z
  .strictObject({
    texto: z.string().min(1).max(AULA_LIMITS.texto),
    /** Nome do áudio gerado desta fala: muda quando o texto ou a voz mudam. */
    voz: z.string().regex(/^[0-9a-f]{12}$/),
    cenas: z.array(CenaSchema).max(12),
  })
  .meta({ id: 'AulaFala' })
export type Fala = z.infer<typeof FalaSchema>

export const AulaPassoSchema = z
  .strictObject({
    explica: z.array(FalaSchema).min(1).max(4),
    vez: FalaSchema,
    dica: FalaSchema,
    acerto: FalaSchema,
    /** A resposta do Pip a "por quê?". */
    porque: FalaSchema.optional(),
  })
  .meta({ id: 'AulaPasso' })
export type AulaPasso = z.infer<typeof AulaPassoSchema>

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
    /** A aula animada do passo (AUL-01). */
    aula: AulaPassoSchema.optional(),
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
    /** A explicação mora no mesmo nó do lance (N5). É também a fala do lance na aula. */
    why: z.string().min(1).max(OPENING_LIMITS.why),
    /** Nome do áudio gerado do `why`. */
    voz: z.string().regex(/^[0-9a-f]{12}$/),
  })
  .meta({ id: 'OpeningMove' })
export type OpeningMove = z.infer<typeof OpeningMoveSchema>

/** O que a aula da variação fala fora dos lances: a abertura e as ideias-chave. */
export const AulaAberturaSchema = z
  .strictObject({
    abre: FalaSchema,
    ideias: z.array(FalaSchema).min(1).max(OPENING_LIMITS.maxKeyIdeas),
  })
  .meta({ id: 'AulaAbertura' })
export type AulaAbertura = z.infer<typeof AulaAberturaSchema>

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
    aula: AulaAberturaSchema,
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

/** O que uma meta mede sozinha, do snapshot (RGM-04). Sem métrica, a pessoa marca à mão. */
export const ROADMAP_METRICS = ['lessons', 'puzzles', 'puzzleRating', 'openings', 'gameWins'] as const
export const ROADMAP_ACTIONS = ['licoes', 'quebra-cabecas', 'aberturas', 'partida'] as const

const text = z.string().min(1).max(400)

export const RoadmapGoalSchema = z.strictObject({
  id: ContentIdSchema,
  text,
  metric: z.enum(ROADMAP_METRICS).optional(),
  target: z.number().int().min(1).optional(),
})
export type RoadmapGoal = z.infer<typeof RoadmapGoalSchema>

export const RoadmapPhaseSchema = z.strictObject({
  id: ContentIdSchema,
  title: text,
  /** Faixa de rating: de `from` (inclusive) a `to` (exclusive); `null` não tem teto. */
  from: z.number().int().min(0),
  to: z.number().int().min(1).nullable(),
  summary: text,
  volume: text,
  study: z.array(text).min(1),
  inApp: z.array(z.strictObject({ action: z.enum(ROADMAP_ACTIONS), text })),
  outside: z.array(text).min(1),
  books: z.array(z.strictObject({ title: text, author: text })),
  goals: z.array(RoadmapGoalSchema).min(1),
})
export type RoadmapPhase = z.infer<typeof RoadmapPhaseSchema>

export const RoadmapSchema = z
  .strictObject({
    version: z.number().int().min(1),
    /** Quando os critérios FIDE foram conferidos. */
    checkedAt: LocalDateSchema,
    disclaimer: text,
    ratingNote: text,
    gm: z.strictObject({
      title: text,
      criteria: z.array(text).min(1),
      note: text,
      sources: z.array(z.strictObject({ label: text, url: z.url() })).min(1),
    }),
    phases: z.array(RoadmapPhaseSchema).min(1),
  })
  .meta({ id: 'Roadmap', description: 'O roteiro do zero a Grande Mestre' })
export type Roadmap = z.infer<typeof RoadmapSchema>
