/**
 * Escreve o roteiro da aula animada em cada passo das lições: `node --import tsx
 * packages/content/scripts/gerar-aulas.ts`. A lição 1 tem roteiro feito à mão (aprovado pelo
 * usuário no protótipo) e só tem as chaves de voz recalculadas.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { AulaPasso, Fala, Lesson } from '@pawnly/core'
import { DATA_DIR } from '../src/load'
import { PORQUES } from './porques'
import { roteiroDoPasso } from './roteiro'
import { chaveDaFala, VOZES, type Voz } from './voz'

const FEITAS_A_MAO = ['o-peao']
const rechaveada = (fala: Fala, voz: Voz): Fala => ({ ...fala, voz: chaveDaFala(fala.texto, voz) })
const daAula = (fala: Fala) => rechaveada(fala, VOZES.aulas)
const doPip = (fala: Fala) => rechaveada(fala, VOZES.pip)

const pasta = join(DATA_DIR, 'lessons')
for (const nome of readdirSync(pasta).filter((n) => n.endsWith('.json'))) {
  const arquivo = join(pasta, nome)
  const licao = JSON.parse(readFileSync(arquivo, 'utf8')) as Lesson
  licao.steps = licao.steps.map((passo, i) => {
    const pronta = passo.aula
    const aula: AulaPasso =
      FEITAS_A_MAO.includes(licao.id) && pronta
        ? {
            explica: pronta.explica.map(daAula),
            vez: doPip(pronta.vez),
            dica: doPip(pronta.dica),
            acerto: doPip(pronta.acerto),
          }
        : roteiroDoPasso(passo, i === 0)
    const porque = PORQUES[licao.id]?.[i]
    if (!porque) throw new Error(`${licao.id} passo ${i + 1}: falta o porquê`)
    const lance = (passo.expected[0] as string).slice(0, 4)
    const para = lance.slice(2)
    const em = /^\S+/.exec(porque)?.[0] as string
    aula.porque = {
      texto: porque,
      voz: chaveDaFala(porque, VOZES.pip),
      cenas: [{ em, seta: lance, casas: [para], aponta: para }],
    }
    return { ...passo, aula }
  })
  writeFileSync(arquivo, `${JSON.stringify(licao, null, 2)}\n`)
}
