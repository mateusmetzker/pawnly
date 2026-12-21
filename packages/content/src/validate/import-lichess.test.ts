import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PuzzleSchema } from '@pawnly/core'
import { describe, expect, it } from 'vitest'
import { importLichess } from '../../scripts/import-lichess'
import {
  bandQuotas,
  createSelector,
  DEFAULT_FLOORS,
  DEFAULT_SELECTION,
  goalFromThemes,
  type LichessRow,
  parseHeader,
  parseRow,
  passesFloors,
  toPuzzle,
} from '../../scripts/lichess'
import { validatePuzzles } from './puzzles'

/**
 * O importador roda à mão, sobre o arquivo do Lichess. Aqui ele lê um CSV
 * pequeno de exemplo, com as mesmas colunas: 4 linhas por faixa de 400 a 699,
 * uma fora das faixas, uma repetida, uma em branco e uma ilegível.
 */
const SAMPLE = fileURLToPath(new URL('../../scripts/sample/lichess_db_puzzle.sample.csv', import.meta.url))
const HEADER = 'PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags,DailyDate'
const THREE_BANDS = { total: 6, minRating: 400, maxRating: 699, band: 100 }

function row(extra: Partial<LichessRow> = {}): LichessRow {
  return {
    id: '8bsHC',
    fen: '4nk2/3r1pp1/2p2n1q/1p1pQ1N1/p2P4/3P4/PP3PP1/2KNR3 b - - 11 24',
    moves: ['f8g8', 'e5e8', 'f6e8', 'e1e8'],
    rating: 403,
    ratingDeviation: 75,
    popularity: 95,
    plays: 5000,
    themes: ['kingsideAttack', 'mate', 'mateIn2', 'middlegame', 'sacrifice', 'short'],
    ...extra,
  }
}

describe('importador do Lichess: leitura do CSV', () => {
  it('PUZ-07 lê as colunas pelo nome do cabeçalho, em qualquer ordem, e reclama da que falta', () => {
    const columns = parseHeader(HEADER)
    const line =
      '8bsHC,4nk2/3r1pp1/2p2n1q/1p1pQ1N1/p2P4/3P4/PP3PP1/2KNR3 b - - 11 24,f8g8 e5e8 f6e8 e1e8,403,75,95,5000,kingsideAttack mate mateIn2 middlegame sacrifice short,https://lichess.org/EGayNu5g/black#48,,'
    expect(parseRow(columns, line)).toEqual(row())

    const shuffled = parseHeader('Rating,PuzzleId,Themes,FEN,Moves,NbPlays,Popularity,RatingDeviation')
    expect(parseRow(shuffled, '403,8bsHC,mate mateIn2,8/8/8/8/8/8/8/8 w - - 0 1,a1a2 a2a3,5000,95,75')).toMatchObject({
      id: '8bsHC',
      rating: 403,
      plays: 5000,
      popularity: 95,
      ratingDeviation: 75,
      themes: ['mate', 'mateIn2'],
      moves: ['a1a2', 'a2a3'],
    })
    expect(() => parseHeader('PuzzleId,FEN,Moves,Rating')).toThrow(/RatingDeviation/)
  })

  it('PUZ-07 linha em branco ou com número ilegível é pulada', () => {
    const columns = parseHeader(HEADER)
    expect(parseRow(columns, '')).toBeNull()
    expect(parseRow(columns, 'zzzzz,8/8/8/8/8/8/8/8 w - - 0 1,a1a2 a2a3,nao-e-numero,75,99,9999,short,x,,')).toBeNull()
  })
})

describe('importador do Lichess: pisos e conversão', () => {
  it('PUZ-07 os pisos são popularidade 90, 527 jogadas e desvio de rating até 90', () => {
    expect(DEFAULT_FLOORS).toEqual({ popularity: 90, plays: 527, ratingDeviation: 90 })
    expect(passesFloors(row({ popularity: 90, plays: 527, ratingDeviation: 90 }))).toBe(true)
    expect(passesFloors(row({ popularity: 89 }))).toBe(false)
    expect(passesFloors(row({ plays: 526 }))).toBe(false)
    expect(passesFloors(row({ ratingDeviation: 91 }))).toBe(false)
  })

  it('PUZ-07 a conversão aplica o lance do adversário e guarda a fonte, o link e a licença no item', () => {
    // FEN do arquivo: Pretas jogam, rei em f8. O lance do adversário é Rg8; a pessoa joga de Brancas a partir daí.
    expect(toPuzzle(row())).toEqual({
      id: '8bsHC',
      fen: '4n1k1/3r1pp1/2p2n1q/1p1pQ1N1/p2P4/3P4/PP3PP1/2KNR3 w - - 12 25',
      lastMove: 'f8g8',
      solution: ['e5e8', 'f6e8', 'e1e8'],
      rating: 403,
      goal: { type: 'mate', moves: 2 },
      themes: ['kingsideAttack', 'mate', 'mateIn2', 'middlegame', 'sacrifice', 'short'],
      source: 'lichess',
      sourceUrl: 'https://lichess.org/training/8bsHC',
      license: 'CC0-1.0',
    })
  })

  it('PUZ-01 o objetivo vem dos temas mateIn1 a mateIn5; sem eles não há objetivo', () => {
    expect(goalFromThemes(['mate', 'mateIn1', 'oneMove'])).toEqual({ type: 'mate', moves: 1 })
    expect(goalFromThemes(['long', 'mateIn5'])).toEqual({ type: 'mate', moves: 5 })
    expect(goalFromThemes(['crushing', 'fork', 'middlegame'])).toBeNull()
    expect(goalFromThemes(['mate'])).toBeNull()
  })

  it('PLY-02 linha com lance ilegal, FEN inválido ou sem lance da pessoa não vira quebra-cabeça', () => {
    expect(toPuzzle(row({ moves: ['f8g8', 'a1h8', 'f6e8', 'e1e8'] }))).toBeNull()
    expect(toPuzzle(row({ moves: ['f8f1', 'e5e8'] }))).toBeNull()
    expect(toPuzzle(row({ fen: '8/8/8/8/8/8/8/8 w - - 0 1' }))).toBeNull()
    expect(toPuzzle(row({ moves: ['f8g8'] }))).toBeNull()
    // a solução precisa terminar num lance da pessoa
    expect(toPuzzle(row({ moves: ['f8g8', 'e5e8', 'f6e8'] }))).toBeNull()
  })
})

describe('importador do Lichess: seleção por faixa', () => {
  it('PUZ-05 a seleção padrão são 600 itens em 18 faixas de 100 pontos, de 400 a 2199', () => {
    const quotas = bandQuotas(DEFAULT_SELECTION)
    expect([...quotas.keys()]).toEqual(Array.from({ length: 18 }, (_, index) => 400 + index * 100))
    expect([...quotas.values()]).toEqual([...Array(6).fill(34), ...Array(12).fill(33)])
    expect([...quotas.values()].reduce((sum, quota) => sum + quota, 0)).toBe(600)
  })

  it('PUZ-05 em cada faixa entram os mais populares; no empate, os mais jogados e depois o id', () => {
    const moves = { fen: row().fen, moves: row().moves, themes: row().themes }
    const selector = createSelector({ total: 2, minRating: 400, maxRating: 599, band: 100 })
    selector.offer(row({ ...moves, id: 'pouco', rating: 410, popularity: 91, plays: 9000 }))
    selector.offer(row({ ...moves, id: 'muito', rating: 420, popularity: 97, plays: 600 }))
    selector.offer(row({ ...moves, id: 'empB', rating: 510, popularity: 95, plays: 700 }))
    selector.offer(row({ ...moves, id: 'empA', rating: 520, popularity: 95, plays: 700 }))
    selector.offer(row({ ...moves, id: 'jogado', rating: 530, popularity: 95, plays: 701 }))
    selector.offer(row({ ...moves, id: 'fora', rating: 600, popularity: 100, plays: 99999 }))
    expect(selector.complete()).toBe(true)
    expect(selector.puzzles().map((puzzle) => puzzle.id)).toEqual(['muito', 'jogado'])

    const tie = createSelector({ total: 1, minRating: 500, maxRating: 599, band: 100 })
    tie.offer(row({ ...moves, id: 'empB', rating: 510, popularity: 95, plays: 700 }))
    tie.offer(row({ ...moves, id: 'empA', rating: 520, popularity: 95, plays: 700 }))
    expect(tie.puzzles().map((puzzle) => puzzle.id)).toEqual(['empA'])
  })
})

describe('importador do Lichess: do CSV de exemplo aos arquivos', () => {
  const run = (options: Partial<Parameters<typeof importLichess>[0]> = {}) =>
    importLichess({
      input: SAMPLE,
      outDir: mkdtempSync(join(tmpdir(), 'pawnly-import-')),
      selection: THREE_BANDS,
      fileDate: '2026-12-20',
      ...options,
    })

  it('PUZ-07 refaz a seleção: duas por faixa, só o que passa nos pisos, sem linha ilegal nem repetida', async () => {
    const result = await run()
    // 400: Bjrlp (98) e 8bsHC (95) ganham de 5EUm6 (92); 6CvDE tem popularidade 89.
    // 500: só AQ7ob e CE7rZ passam (8owml tem 526 jogadas; 2mIIM tem desvio 91).
    // 600: 6i2ti é a mais popular, mas tem lance ilegal; entram Bgpzt (94) e 9oJC7 (93).
    expect(result.puzzles.map((puzzle) => puzzle.id)).toEqual(['8bsHC', 'Bjrlp', 'AQ7ob', 'CE7rZ', 'Bgpzt', '9oJC7'])
    expect(result.linesRead).toBe(16)
    expect(validatePuzzles(result.puzzles)).toEqual([])
  })

  it('PUZ-07 grava lichess.json no formato do conteúdo e um SOURCE.md com a fonte, a data, a licença e os filtros', async () => {
    const result = await run()
    const stored = PuzzleSchema.array().parse(JSON.parse(readFileSync(result.outFile, 'utf8')))
    expect(stored).toEqual(result.puzzles)
    for (const puzzle of stored) {
      expect(puzzle.source).toBe('lichess')
      expect(puzzle.license).toBe('CC0-1.0')
      expect(puzzle.sourceUrl).toBe(`https://lichess.org/training/${puzzle.id}`)
    }
    const source = readFileSync(result.sourceFile, 'utf8')
    expect(source).toContain('https://database.lichess.org/#puzzles')
    expect(source).toContain('lichess_db_puzzle.sample.csv')
    expect(source).toContain('2026-12-20')
    expect(source).toContain('CC0')
    expect(source).toContain('Popularity >= 90')
    expect(source).toContain('NbPlays >= 527')
    expect(source).toContain('RatingDeviation <= 90')
  })

  it('PUZ-05 com o limite de linhas atingido e faixa incompleta, o importador lê mais até fechar', async () => {
    const result = await run({ lines: 1 })
    expect(result.puzzles).toHaveLength(6)
    expect(result.linesRead).toBeGreaterThan(1)
  })

  it('PUZ-05 se o arquivo não fecha a cota de uma faixa, o importador falha dizendo qual', async () => {
    await expect(run({ selection: { ...THREE_BANDS, total: 9 } })).rejects.toThrow(/500: faltam 1/)
  })
})
