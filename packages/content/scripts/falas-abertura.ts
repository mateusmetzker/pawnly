/** As falas que a aula de abertura precisa ter gravadas, e quais ainda não têm arquivo. */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { Opening } from '@pawnly/core'

export function falasDasAberturas(openings: readonly Opening[]): Map<string, string> {
  const falas = new Map<string, string>()
  for (const { variations } of openings) {
    for (const { line, aula } of variations) {
      for (const { why, voz } of line) falas.set(voz, why)
      for (const { texto, voz } of [aula.abre, ...aula.ideias]) falas.set(voz, texto)
    }
  }
  return falas
}

/** Uma fala está pronta quando tem o `.mp3` e o `.json` em todas as pastas. */
export function falasSemAudio(falas: ReadonlyMap<string, string>, pastas: readonly string[]) {
  return [...falas]
    .filter(([chave]) =>
      pastas.some((pasta) => ['mp3', 'json'].some((tipo) => !existsSync(join(pasta, `${chave}.${tipo}`)))),
    )
    .map(([chave, texto]) => ({ chave, texto }))
}
