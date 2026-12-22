/**
 * Os schemas do conteúdo. O formato é contrato da API e mora no core; este
 * arquivo é a porta do pacote para quem escreve ou importa conteúdo.
 */
export {
  AULA_LIMITS,
  type AulaAbertura,
  AulaAberturaSchema,
  type AulaPasso,
  AulaPassoSchema,
  type Cena,
  type Fala,
  LESSON_LIMITS,
  type Lesson,
  LessonSchema,
  type LessonStep,
  LessonStepSchema,
  OPENING_LIMITS,
  type Opening,
  type OpeningMove,
  OpeningMoveSchema,
  OpeningSchema,
  type OpeningVariation,
  OpeningVariationSchema,
  type Puzzle,
  PuzzleSchema,
  TRAIL_LEVEL_IDS,
  type Trail,
  TrailSchema,
} from '@pawnly/core'
