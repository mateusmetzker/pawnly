import { spawn } from 'node:child_process'
import { createReadStream, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { createInterface } from 'node:readline'
import type { Readable } from 'node:stream'
import { fileURLToPath } from 'node:url'
import type { Puzzle } from '@pawnly/core'
import { validatePuzzles } from '../src/validate/puzzles'
import {
  type Columns,
  createSelector,
  DEFAULT_FLOORS,
  DEFAULT_SELECTION,
  type Floors,
  formatPuzzles,
  formatSource,
  parseHeader,
  parseRow,
  passesFloors,
  type Selection,
} from './lichess'

/**
 * Importador dos quebra-cabeças do Lichess. Roda à mão; o resultado é commitado.
 *
 *   node --import tsx packages/content/scripts/import-lichess.ts lichess_db_puzzle.csv.zst
 *
 * Aceita o arquivo `.csv.zst` (lido por `zstd -dc`, que precisa estar instalado)
 * ou o `.csv` já aberto. Opções: `--out <pasta>`, `--lines <n>` (quantas linhas
 * ler antes de parar; se alguma faixa não fechar a cota, lê mais), `--date
 * <YYYY-MM-DD>` (a data do arquivo do Lichess; padrão: a data de modificação).
 *
 * Nenhuma chamada de rede: o arquivo é baixado antes, de
 * https://database.lichess.org/#puzzles.
 */

export const DEFAULT_OUT = fileURLToPath(new URL('../data/puzzles', import.meta.url))
export const DEFAULT_LINES = 400_000

export interface ImportOptions {
  input: string
  outDir?: string
  /** Linhas a ler antes de parar. Com faixa incompleta, a leitura segue até fechar ou o arquivo acabar. */
  lines?: number
  fileDate?: string
  floors?: Floors
  selection?: Selection
}

export interface ImportResult {
  puzzles: Puzzle[]
  linesRead: number
  outFile: string
  sourceFile: string
}

function open(input: string): { stream: Readable; done: Promise<void>; stop: () => void } {
  if (!input.endsWith('.zst')) {
    const stream = createReadStream(input)
    return { stream, done: Promise.resolve(), stop: () => stream.destroy() }
  }
  const child = spawn('zstd', ['-dc', input], { stdio: ['ignore', 'pipe', 'inherit'] })
  let stopped = false
  const done = new Promise<void>((resolve, reject) => {
    child.on('error', (error) => reject(new Error(`não deu para rodar o zstd: ${error.message}`)))
    child.on('close', (code) => {
      if (code === 0 || stopped) resolve()
      else reject(new Error(`zstd terminou com o código ${code}`))
    })
  })
  return {
    stream: child.stdout,
    done,
    stop: () => {
      stopped = true
      child.kill()
    },
  }
}

/** Lê o arquivo, seleciona, confere com o validador do conteúdo e grava `lichess.json` e `SOURCE.md`. */
export async function importLichess(options: ImportOptions): Promise<ImportResult> {
  const floors = options.floors ?? DEFAULT_FLOORS
  const selection = options.selection ?? DEFAULT_SELECTION
  const limit = options.lines ?? DEFAULT_LINES
  const outDir = options.outDir ?? DEFAULT_OUT
  const selector = createSelector(selection)

  const source = open(options.input)
  let columns: Columns | null = null
  let linesRead = 0
  for await (const line of createInterface({ input: source.stream, crlfDelay: Number.POSITIVE_INFINITY })) {
    if (columns === null) {
      columns = parseHeader(line)
      continue
    }
    linesRead++
    const row = parseRow(columns, line)
    if (row && passesFloors(row, floors)) selector.offer(row)
    if (linesRead >= limit && selector.complete()) {
      // Já tem o que precisa: não lê o resto do arquivo.
      source.stop()
      break
    }
  }
  await source.done
  if (columns === null) throw new Error('o arquivo está vazio')

  const missing = selector.missing()
  if (missing.size > 0) {
    const detail = [...missing].map(([start, lack]) => `${start}: faltam ${lack}`).join('; ')
    throw new Error(`o arquivo não fecha a cota de todas as faixas (${detail})`)
  }
  const puzzles = selector.puzzles()
  const violations = validatePuzzles(puzzles)
  if (violations.length > 0) {
    const detail = violations
      .slice(0, 10)
      .map((violation) => `${violation.where}: ${violation.rule}`)
      .join('; ')
    throw new Error(`a seleção quebra ${violations.length} regra(s) de conteúdo (${detail})`)
  }

  mkdirSync(outDir, { recursive: true })
  const outFile = join(outDir, 'lichess.json')
  const sourceFile = join(outDir, 'SOURCE.md')
  writeFileSync(outFile, formatPuzzles(puzzles))
  writeFileSync(
    sourceFile,
    formatSource({
      file: basename(options.input),
      fileDate: options.fileDate ?? statSync(options.input).mtime.toISOString().slice(0, 10),
      linesRead,
      count: puzzles.length,
      floors,
      selection,
    }),
  )
  return { puzzles, linesRead, outFile, sourceFile }
}

function parseArgs(argv: readonly string[]): ImportOptions {
  const options: ImportOptions = { input: '' }
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index] as string
    const value = argv[index + 1]
    if (arg === '--out' && value) options.outDir = argv[++index] as string
    else if (arg === '--lines' && value) options.lines = Number(argv[++index])
    else if (arg === '--date' && value) options.fileDate = argv[++index] as string
    else if (!arg.startsWith('--') && options.input === '') options.input = arg
    else throw new Error(`argumento desconhecido: ${arg}`)
  }
  if (options.input === '') {
    throw new Error(
      'uso: import-lichess.ts <lichess_db_puzzle.csv.zst> [--out <pasta>] [--lines <n>] [--date <YYYY-MM-DD>]',
    )
  }
  return options
}

async function main(): Promise<void> {
  try {
    const result = await importLichess(parseArgs(process.argv.slice(2)))
    console.log(`${result.puzzles.length} quebra-cabeças em ${result.outFile} (${result.linesRead} linhas lidas)`)
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) void main()
