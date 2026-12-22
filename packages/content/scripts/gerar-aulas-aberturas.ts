/**
 * Escreve as falas das aulas de abertura no próprio JSON de `data/openings/`:
 * `node --import tsx packages/content/scripts/gerar-aulas-aberturas.ts`, depois `npm run lint:fix`.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DATA_DIR } from '../src/load'
import { comFalas } from './roteiro-abertura'

const pasta = join(DATA_DIR, 'openings')
for (const nome of readdirSync(pasta).filter((n) => n.endsWith('.json'))) {
  const arquivo = join(pasta, nome)
  const abertura = comFalas(JSON.parse(readFileSync(arquivo, 'utf8')))
  writeFileSync(arquivo, `${JSON.stringify(abertura, null, 2)}\n`)
}
