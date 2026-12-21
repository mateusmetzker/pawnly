// Copia o motor Stockfish (GPL-3.0, componente separado: design T-03) do pacote
// npm para `public/engine/`, que fica fora do git. Roda antes do build e do dev.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const pkgDir = dirname(require.resolve('stockfish/package.json'))
const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'engine')

/** Os arquivos servidos em `/engine/`: o build lite single-thread (sem SharedArrayBuffer) e a licença. */
const FILES = [
  ['bin/stockfish-19-lite-single.js', 'stockfish-19-lite-single.js'],
  ['bin/stockfish-19-lite-single.wasm', 'stockfish-19-lite-single.wasm'],
  ['Copying.txt', 'Copying.txt'],
]

mkdirSync(outDir, { recursive: true })
for (const [from, to] of FILES) {
  const source = join(pkgDir, from)
  if (!existsSync(source)) {
    console.error(`copy-engine: não achei ${source}`)
    process.exit(1)
  }
  copyFileSync(source, join(outDir, to))
}
console.log(`copy-engine: ${FILES.length} arquivos em ${outDir}`)
