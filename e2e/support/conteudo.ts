import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * O conteúdo do checkout, lido dos arquivos de `packages/content/data`. As
 * specs jogam os lances que o conteúdo manda, em vez de citar lances fixos:
 * assim continuam valendo quando a trilha cresce.
 */

const DATA = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'packages', 'content', 'data')

export interface PassoDeLicao {
  fen: string
  instruction: string
  expected: string[]
  hint: string
  success: string
}

export interface Licao {
  id: string
  title: string
  minutes: number
  steps: PassoDeLicao[]
}

export interface NivelDaTrilha {
  id: string
  title: string
  lessons: string[]
}

export function lerTrilha(): NivelDaTrilha[] {
  const trilha = JSON.parse(readFileSync(join(DATA, 'trail.json'), 'utf8')) as { levels: NivelDaTrilha[] }
  return trilha.levels
}

export function lerLicao(id: string): Licao {
  return JSON.parse(readFileSync(join(DATA, 'lessons', `${id}.json`), 'utf8')) as Licao
}

/** As lições na ordem da trilha. */
export function licoesNaOrdem(): Licao[] {
  return lerTrilha().flatMap((nivel) => nivel.lessons.map(lerLicao))
}
