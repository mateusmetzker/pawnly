import { type Puzzle, PuzzleSchema, positionFromFen, replay, tryUci } from '@pawnly/core'

/**
 * Importação do banco de quebra-cabeças do Lichess (CC0): leitura do CSV,
 * pisos de qualidade, conversão para o formato do Pawnly e seleção por faixa
 * de rating. Tudo aqui é puro; quem lê arquivo é `import-lichess.ts`.
 *
 * Formato do CSV (https://database.lichess.org/#puzzles): `FEN` é a posição
 * ANTES do lance do adversário; o primeiro lance de `Moves` é dele, e a pessoa
 * joga a partir do segundo.
 */

export const LICHESS_PAGE = 'https://database.lichess.org/#puzzles'
export const LICHESS_FILE = 'https://database.lichess.org/lichess_db_puzzle.csv.zst'

const REQUIRED = ['PuzzleId', 'FEN', 'Moves', 'Rating', 'RatingDeviation', 'Popularity', 'NbPlays', 'Themes'] as const
type Column = (typeof REQUIRED)[number]
export type Columns = Record<Column, number>

export interface LichessRow {
  id: string
  /** A posição antes do lance do adversário. */
  fen: string
  /** `moves[0]` é do adversário. */
  moves: string[]
  rating: number
  ratingDeviation: number
  popularity: number
  plays: number
  themes: string[]
}

/** Lê o cabeçalho e devolve o índice de cada coluna usada. Falha dizendo a coluna que falta. */
export function parseHeader(line: string): Columns {
  const names = line.trim().split(',')
  const columns = {} as Columns
  for (const name of REQUIRED) {
    const index = names.indexOf(name)
    if (index === -1) throw new Error(`o CSV do Lichess não tem a coluna ${name}`)
    columns[name] = index
  }
  return columns
}

/** Uma linha do CSV. `null` para linha vazia ou com número ilegível. Nenhum campo do arquivo tem vírgula. */
export function parseRow(columns: Columns, line: string): LichessRow | null {
  const cells = line.trim().split(',')
  const cell = (name: Column) => cells[columns[name]] ?? ''
  const numbers = [cell('Rating'), cell('RatingDeviation'), cell('Popularity'), cell('NbPlays')].map(Number)
  if (cell('PuzzleId') === '' || numbers.some((value) => !Number.isFinite(value))) return null
  const [rating, ratingDeviation, popularity, plays] = numbers as [number, number, number, number]
  return {
    id: cell('PuzzleId'),
    fen: cell('FEN'),
    moves: cell('Moves').split(' ').filter(Boolean),
    rating,
    ratingDeviation,
    popularity,
    plays,
    themes: cell('Themes').split(' ').filter(Boolean),
  }
}

/** Pisos de qualidade: só entra quebra-cabeça bem avaliado, muito jogado e de rating estável. */
export interface Floors {
  popularity: number
  plays: number
  ratingDeviation: number
}

export const DEFAULT_FLOORS: Floors = { popularity: 90, plays: 527, ratingDeviation: 90 }

export function passesFloors(row: LichessRow, floors: Floors = DEFAULT_FLOORS): boolean {
  return (
    row.popularity >= floors.popularity && row.plays >= floors.plays && row.ratingDeviation <= floors.ratingDeviation
  )
}

/** "Mate em N" a partir dos temas `mateIn1` a `mateIn5`; sem um deles, o quebra-cabeça não tem objetivo declarado. */
export function goalFromThemes(themes: readonly string[]): Puzzle['goal'] {
  for (const theme of themes) {
    const match = /^mateIn([1-5])$/.exec(theme)
    if (match) return { type: 'mate', moves: Number(match[1]) }
  }
  return null
}

export function sourceUrlOf(id: string): string {
  return `https://lichess.org/training/${id}`
}

/**
 * Converte a linha no formato do Pawnly: aplica o lance do adversário, guarda
 * a posição que a pessoa vê e a solução a partir do lance dela, com a fonte e
 * a licença no próprio item (PUZ-07). `null` se algum lance não for legal ou
 * se o item não couber no schema.
 */
export function toPuzzle(row: LichessRow): Puzzle | null {
  const [opponentMove, ...solution] = row.moves
  if (opponentMove === undefined || solution.length === 0 || solution.length % 2 === 0) return null
  const before = positionFromFen(row.fen)
  if (!before.ok) return null
  const shown = tryUci(before.pos, opponentMove)
  if (!shown.ok) return null
  if (!replay(shown.pos, solution).ok) return null
  const parsed = PuzzleSchema.safeParse({
    id: row.id,
    fen: shown.pos.fen,
    lastMove: opponentMove,
    solution,
    rating: row.rating,
    goal: goalFromThemes(row.themes),
    themes: row.themes,
    source: 'lichess',
    sourceUrl: sourceUrlOf(row.id),
    license: 'CC0-1.0',
  })
  return parsed.success ? parsed.data : null
}

/** Quantos quebra-cabeças e em que faixas de rating. */
export interface Selection {
  total: number
  minRating: number
  /** Incluído. */
  maxRating: number
  band: number
}

/** 600 itens em 18 faixas de 100 pontos, de 400 a 2199: 34 nas seis primeiras e 33 nas outras. */
export const DEFAULT_SELECTION: Selection = { total: 600, minRating: 400, maxRating: 2199, band: 100 }

/** A cota de cada faixa (início da faixa -> quantidade). O resto da divisão vai para as faixas mais fáceis. */
export function bandQuotas(selection: Selection): Map<number, number> {
  const starts: number[] = []
  for (let start = selection.minRating; start <= selection.maxRating; start += selection.band) starts.push(start)
  const base = Math.floor(selection.total / starts.length)
  const extra = selection.total - base * starts.length
  return new Map(starts.map((start, index) => [start, base + (index < extra ? 1 : 0)]))
}

/** Melhor primeiro: mais popular, depois mais jogado, depois o id (para o resultado ser sempre o mesmo). */
function better(a: LichessRow, b: LichessRow): number {
  return b.popularity - a.popularity || b.plays - a.plays || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}

export interface Selector {
  /** Oferece uma linha que já passou nos pisos. Linha que não converte (lance ilegal) não entra. */
  offer(row: LichessRow): void
  /** Toda faixa já fechou a cota. */
  complete(): boolean
  /** A seleção, por rating e id. */
  puzzles(): Puzzle[]
  /** Faixas abaixo da cota: início da faixa -> quantos faltam. */
  missing(): Map<number, number>
}

/**
 * Seleção por faixa com memória limitada: de cada faixa ficam só os melhores
 * até a cota, então o arquivo inteiro pode passar por aqui linha a linha. A
 * conversão (que confere cada lance) só roda para a linha que entraria na faixa.
 */
export function createSelector(selection: Selection = DEFAULT_SELECTION): Selector {
  const quotas = bandQuotas(selection)
  const bands = new Map<number, { row: LichessRow; puzzle: Puzzle }[]>([...quotas.keys()].map((start) => [start, []]))
  const seen = new Set<string>()

  const bandOf = (rating: number): number =>
    selection.minRating + Math.floor((rating - selection.minRating) / selection.band) * selection.band

  return {
    offer(row) {
      if (row.rating < selection.minRating || row.rating > selection.maxRating || seen.has(row.id)) return
      const start = bandOf(row.rating)
      const picked = bands.get(start)
      const quota = quotas.get(start) ?? 0
      if (!picked || quota === 0) return
      const last = picked[picked.length - 1]
      if (picked.length >= quota && last !== undefined && better(row, last.row) >= 0) return
      const puzzle = toPuzzle(row)
      if (!puzzle) return
      seen.add(row.id)
      picked.push({ row, puzzle })
      picked.sort((a, b) => better(a.row, b.row))
      if (picked.length > quota) {
        const dropped = picked.pop()
        if (dropped) seen.delete(dropped.row.id)
      }
    },
    complete() {
      for (const [start, picked] of bands) if (picked.length < (quotas.get(start) ?? 0)) return false
      return true
    },
    puzzles() {
      return [...bands.values()]
        .flat()
        .map((item) => item.puzzle)
        .sort((a, b) => a.rating - b.rating || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    },
    missing() {
      const short = new Map<number, number>()
      for (const [start, picked] of bands) {
        const lack = (quotas.get(start) ?? 0) - picked.length
        if (lack > 0) short.set(start, lack)
      }
      return short
    },
  }
}

/** O arquivo de dados: uma lista JSON com um quebra-cabeça por linha, para o diff ficar legível. */
export function formatPuzzles(puzzles: readonly Puzzle[]): string {
  return `[\n${puzzles.map((puzzle) => JSON.stringify(puzzle)).join(',\n')}\n]\n`
}

export interface SourceInfo {
  /** Nome do arquivo lido. */
  file: string
  /** Data do arquivo do Lichess, `YYYY-MM-DD`. */
  fileDate: string
  linesRead: number
  count: number
  floors: Floors
  selection: Selection
}

/** O `SOURCE.md` que acompanha os dados: de onde vieram, quando, sob que licença e com que filtros. */
export function formatSource(info: SourceInfo): string {
  const { floors, selection } = info
  return `# Quebra-cabeças: fonte e licença

- **Fonte**: banco de quebra-cabeças do Lichess, ${LICHESS_PAGE}
- **Arquivo**: \`${info.file}\` (${LICHESS_FILE}), de ${info.fileDate}
- **Licença**: Creative Commons CC0 1.0 (domínio público). O texto do site está em \`docs/third-party/lichess.md\`.
- **Itens**: ${info.count}, em \`lichess.json\`. Cada item guarda \`source\`, \`sourceUrl\` e \`license\`.

## Como a seleção foi feita

Gerado por \`packages/content/scripts/import-lichess.ts\`, que leu ${info.linesRead} linhas do arquivo.

- Pisos: \`Popularity >= ${floors.popularity}\`, \`NbPlays >= ${floors.plays}\`, \`RatingDeviation <= ${floors.ratingDeviation}\`.
- Faixas de ${selection.band} pontos de rating, de ${selection.minRating} a ${selection.maxRating}; ${selection.total} itens no total, divididos por igual entre as faixas (o resto vai para as mais fáceis).
- Em cada faixa entram os mais populares; no empate, os mais jogados e depois a ordem do id.
- O lance do adversário (o primeiro de \`Moves\`) já vem aplicado: \`fen\` é a posição que a pessoa vê e \`lastMove\` é esse lance.
- \`goal\` vem dos temas \`mateIn1\` a \`mateIn5\`. \`sourceUrl\` é \`https://lichess.org/training/<id>\`.

Para refazer:

\`\`\`bash
node --import tsx packages/content/scripts/import-lichess.ts lichess_db_puzzle.csv.zst
\`\`\`
`
}
