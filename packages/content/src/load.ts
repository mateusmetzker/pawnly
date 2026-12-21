import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  type Lesson,
  LessonSchema,
  type Opening,
  OpeningSchema,
  type Puzzle,
  PuzzleSchema,
  RoadmapSchema,
  TrailSchema,
} from '@pawnly/core'
import type { z } from 'zod'
import { type Content, ContentError, type Violation } from './types'
import { validateLessons } from './validate/lessons'
import { validateOpenings } from './validate/openings'
import { validatePuzzles } from './validate/puzzles'
import { validateRoadmap } from './validate/roadmap'

/** A pasta `data/` deste pacote. */
export const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'data')

function jsonFiles(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .sort()
}

function read<S extends z.ZodType>(file: string, where: string, schema: S, violations: Violation[]): z.infer<S> | null {
  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'))
  } catch (error) {
    violations.push({ where, rule: 'file.unreadable', message: error instanceof Error ? error.message : String(error) })
    return null
  }
  const parsed = schema.safeParse(raw)
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      violations.push({ where: `${where}:${issue.path.join('.')}`, rule: 'schema', message: issue.message })
    }
    return null
  }
  return parsed.data
}

/**
 * Lê e valida todo o conteúdo de `dir` (padrão: `data/` do pacote):
 *
 * - `trail.json`: a trilha;
 * - `lessons/<id>.json`: uma lição por arquivo, com o nome igual ao id;
 * - `openings/*.json`: uma abertura por arquivo; a ordem da lista é a dos nomes de arquivo;
 * - `puzzles/*.json`: uma lista de quebra-cabeças por arquivo;
 * - `roadmap.json`: o roteiro até Grande Mestre.
 *
 * Falha com `ContentError` se qualquer regra for quebrada: conteúdo inválido
 * não chega à tela (N1, N5).
 */
export function loadContent(dir: string = DATA_DIR): Content {
  const violations: Violation[] = []

  const trail = read(join(dir, 'trail.json'), 'trail.json', TrailSchema, violations) ?? { levels: [] }

  const lessons: Lesson[] = []
  for (const name of jsonFiles(join(dir, 'lessons'))) {
    const where = `lessons/${name}`
    const lesson = read(join(dir, 'lessons', name), where, LessonSchema, violations)
    if (!lesson) continue
    if (`${lesson.id}.json` !== name) {
      violations.push({
        where,
        rule: 'lesson.file_name',
        message: `o arquivo da lição "${lesson.id}" se chama ${lesson.id}.json`,
      })
    }
    lessons.push(lesson)
  }

  const openings: Opening[] = []
  for (const name of jsonFiles(join(dir, 'openings'))) {
    const opening = read(join(dir, 'openings', name), `openings/${name}`, OpeningSchema, violations)
    if (opening) openings.push(opening)
  }

  const puzzles: Puzzle[] = []
  for (const name of jsonFiles(join(dir, 'puzzles'))) {
    const list = read(join(dir, 'puzzles', name), `puzzles/${name}`, PuzzleSchema.array(), violations)
    if (list) puzzles.push(...list)
  }

  const roadmapFile = join(dir, 'roadmap.json')
  const roadmap = existsSync(roadmapFile)
    ? (read(roadmapFile, 'roadmap.json', RoadmapSchema, violations) ?? undefined)
    : undefined
  if (roadmap) violations.push(...validateRoadmap(roadmap))

  violations.push(...validateLessons(trail, lessons), ...validateOpenings(openings), ...validatePuzzles(puzzles))
  if (violations.length > 0) throw new ContentError(violations)

  const byId = new Map(lessons.map((lesson) => [lesson.id, lesson]))
  const ordered: Record<string, Lesson> = {}
  for (const level of trail.levels) {
    for (const id of level.lessons) {
      const lesson = byId.get(id)
      if (lesson) ordered[id] = lesson
    }
  }
  return { trail, lessons: ordered, openings, puzzles, roadmap }
}
