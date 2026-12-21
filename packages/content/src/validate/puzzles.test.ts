import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isCheckmate, type Puzzle, positionFromFen, replay, turnOf } from '@pawnly/core'
import { describe, expect, it } from 'vitest'
import { ContentError, DATA_DIR, loadContent } from '../index'
import { PUZZLE_TARGETS, validatePuzzles, validatePuzzleTargets } from './puzzles'

/** Mate em 2 de corredor, com as Brancas: Dxe8+ Txe8, Txe8#. */
const BASE: Puzzle = {
  id: 'corredor',
  fen: '3r2k1/5ppp/8/8/8/8/4Q1PP/4R1K1 w - - 0 1',
  lastMove: 'd7d8',
  solution: ['e2e8', 'd8e8', 'e1e8'],
  rating: 900,
  goal: { type: 'mate', moves: 2 },
  themes: ['mateIn2', 'backRankMate'],
  source: 'lichess',
  sourceUrl: 'https://lichess.org/training/corredor',
  license: 'CC0-1.0',
}

function rules(...puzzles: Puzzle[]): string[] {
  return validatePuzzles(puzzles).map((violation) => violation.rule)
}

/** Os itens como estão gravados nos arquivos, sem passar pelo schema. */
function storedPuzzles(): Record<string, unknown>[] {
  const dir = join(DATA_DIR, 'puzzles')
  return readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .flatMap((name) => JSON.parse(readFileSync(join(dir, name), 'utf8')) as Record<string, unknown>[])
}

describe('os quebra-cabeças do repositório', () => {
  const puzzles = loadContent().puzzles

  it('PUZ-07 há 500 ou mais quebra-cabeças e nenhum quebra regra de conteúdo', () => {
    expect(puzzles.length).toBeGreaterThanOrEqual(500)
    expect(validatePuzzles(puzzles)).toEqual([])
    expect(new Set(puzzles.map((puzzle) => puzzle.id)).size).toBe(puzzles.length)
  })

  it('PUZ-07 cada item gravado traz a fonte, o link de origem e a licença, e a licença permite redistribuir', () => {
    const stored = storedPuzzles()
    expect(stored.length).toBe(puzzles.length)
    for (const item of stored) {
      expect(item.source, String(item.id)).toBe('lichess')
      expect(item.license, String(item.id)).toBe('CC0-1.0')
      expect(item.sourceUrl, String(item.id)).toBe(`https://lichess.org/training/${String(item.id)}`)
    }
    // a pasta dos dados diz de onde vieram e sob que licença
    const source = readFileSync(join(DATA_DIR, 'puzzles', 'SOURCE.md'), 'utf8')
    expect(source).toContain('https://database.lichess.org/#puzzles')
    expect(source).toContain('CC0')
  })

  it('PUZ-07 o texto da licença do Lichess está no repositório, em docs/third-party', () => {
    const doc = readFileSync(join(DATA_DIR, '..', '..', '..', 'docs', 'third-party', 'lichess.md'), 'utf8')
    expect(doc).toContain(
      'Database exports are released under the Creative Commons CC0 license. Use them for research, commercial purpose, publication, anything you like. You can download, modify and redistribute them, without asking for permission.',
    )
    expect(doc).toContain('https://database.lichess.org/')
  })

  it('PUZ-01 toda posição é legal, tem os dois reis e diz de quem é a vez', () => {
    for (const puzzle of puzzles) {
      const opened = positionFromFen(puzzle.fen)
      if (!opened.ok) throw new Error(`${puzzle.id}: FEN inválido`)
      expect(['white', 'black'], puzzle.id).toContain(turnOf(opened.pos))
    }
  })

  it('PUZ-01 o objetivo "mate em N" vale para quem tem o tema e termina mesmo em xeque-mate, em N lances', () => {
    let withGoal = 0
    for (const puzzle of puzzles) {
      const theme = puzzle.themes.find((name) => /^mateIn[1-5]$/.test(name))
      if (theme === undefined) {
        expect(puzzle.goal, puzzle.id).toBeNull()
        continue
      }
      withGoal++
      expect(puzzle.goal, puzzle.id).toEqual({ type: 'mate', moves: Number(theme.slice(-1)) })
      const opened = positionFromFen(puzzle.fen)
      if (!opened.ok) throw new Error(`${puzzle.id}: FEN inválido`)
      const played = replay(opened.pos, puzzle.solution)
      if (!played.ok) throw new Error(`${puzzle.id}: solução ilegal`)
      expect(isCheckmate(played.pos), puzzle.id).toBe(true)
      expect((puzzle.solution.length + 1) / 2, puzzle.id).toBe(puzzle.goal?.moves)
    }
    expect(withGoal).toBeGreaterThan(100)
  })

  it('PUZ-02 todo lance da solução é legal em sequência, e a pessoa faz o primeiro e o último', () => {
    for (const puzzle of puzzles) {
      const opened = positionFromFen(puzzle.fen)
      if (!opened.ok) throw new Error(`${puzzle.id}: FEN inválido`)
      const played = replay(opened.pos, puzzle.solution)
      expect(played.ok, `${puzzle.id}: ${puzzle.solution.join(' ')}`).toBe(true)
      expect(puzzle.solution.length % 2, puzzle.id).toBe(1)
      if (played.ok) expect(played.moves[0]?.color, puzzle.id).toBe(turnOf(opened.pos))
    }
  })

  it('PUZ-05 o conteúdo cumpre as metas: cada faixa de 100 pontos de 500 a 2099 tem 33 ou mais', () => {
    expect(validatePuzzleTargets(puzzles)).toEqual([])
    for (let start = 500; start <= 2099; start += 100) {
      const count = puzzles.filter((puzzle) => puzzle.rating >= start && puzzle.rating < start + 100).length
      expect(count, `faixa ${start}`).toBeGreaterThanOrEqual(33)
    }
  })

  it('PUZ-05 para todo rating de 600 a 2000 há pelo menos um lote de 20 a até 100 pontos', () => {
    for (let rating = 600; rating <= 2000; rating++) {
      const near = puzzles.filter((puzzle) => Math.abs(puzzle.rating - rating) <= 100).length
      expect(near, `rating ${rating}`).toBeGreaterThanOrEqual(20)
    }
  })
})

describe('validatePuzzles: as regras de conteúdo', () => {
  it('PUZ-07 aceita um quebra-cabeça bem formado', () => {
    expect(validatePuzzles([BASE])).toEqual([])
    expect(validatePuzzles([])).toEqual([])
  })

  it('PUZ-07 recusa item sem a fonte no formato certo: link que não é o do próprio quebra-cabeça', () => {
    expect(rules({ ...BASE, sourceUrl: 'https://lichess.org/training/outro' })).toEqual(['puzzle.source_url'])
    expect(rules({ ...BASE, sourceUrl: 'https://exemplo.test/corredor' })).toEqual(['puzzle.source_url'])
  })

  it('PUZ-07 recusa id repetido', () => {
    expect(rules(BASE, BASE)).toEqual(['puzzle.duplicate_id'])
  })

  it('PLY-02 recusa posição sem rei, incompleta ou ilegal', () => {
    expect(rules({ ...BASE, fen: '8/8/8/8/8/8/4Q1PP/4R3 w - - 0 1' })).toEqual(['puzzle.fen_invalid'])
    expect(rules({ ...BASE, fen: '3r2k1/5ppp/8/8/8/8/4Q1PP/4R1K1' })).toEqual(['puzzle.fen_incomplete'])
    // as Pretas estão em xeque e a vez é das Brancas: a posição não sai de lance legal
    expect(rules({ ...BASE, fen: '3rQ1k1/5ppp/8/8/8/8/6PP/4R1K1 w - - 0 1' })).toEqual(['puzzle.fen_invalid'])
  })

  it('PLY-02 recusa solução com lance ilegal e diz qual', () => {
    const bad = validatePuzzles([{ ...BASE, solution: ['e2e8', 'd8d1', 'e1e8'] }])
    expect(bad).toEqual([
      { where: 'corredor', rule: 'puzzle.solution_illegal', message: expect.stringContaining('d8d1') },
    ])
    expect(rules({ ...BASE, solution: ['e2e9'] as string[] })).toContain('puzzle.solution_illegal')
  })

  it('PUZ-02 recusa solução que termina num lance do adversário', () => {
    expect(rules({ ...BASE, solution: ['e2e8', 'd8e8'], goal: null, themes: [] })).toEqual(['puzzle.solution_parity'])
  })

  it('PUZ-02 recusa lastMove que não é o lance do adversário que montou a posição', () => {
    // em d8 há uma torre preta que veio de d7: outra casa de destino, ou origem ainda ocupada, não serve
    expect(rules({ ...BASE, lastMove: 'e2e8' })).toEqual(['puzzle.last_move'])
    expect(rules({ ...BASE, lastMove: 'g8d8' })).toEqual(['puzzle.last_move'])
    expect(rules({ ...BASE, lastMove: 'a1a2' })).toEqual(['puzzle.last_move'])
  })

  it('PUZ-01 recusa objetivo que não bate com o tema, com o tamanho da linha ou com a posição final', () => {
    expect(rules({ ...BASE, goal: null })).toEqual(['puzzle.goal_theme'])
    expect(rules({ ...BASE, themes: ['backRankMate'] })).toEqual(['puzzle.goal_theme'])
    expect(rules({ ...BASE, goal: { type: 'mate', moves: 3 }, themes: ['mateIn3'] })).toEqual(['puzzle.goal_moves'])
    // a dama vai a e7: são 3 lances, mas a linha não acaba em mate
    expect(rules({ ...BASE, solution: ['e2e7', 'd8d1', 'e1d1'] })).toEqual(['puzzle.goal_not_mate'])
  })
})

describe('validatePuzzleTargets: as metas da v1', () => {
  const band = (start: number, count: number): Puzzle[] =>
    Array.from({ length: count }, (_, index) => ({
      ...BASE,
      id: `r${start}-${index}`,
      sourceUrl: `https://lichess.org/training/r${start}-${index}`,
      rating: start + ((index * 3) % 100),
    }))
  const full = (): Puzzle[] => {
    const all: Puzzle[] = []
    for (let start = 400; start <= 2100; start += 100) all.push(...band(start, 34))
    return all
  }

  it('PUZ-05 um conjunto com 34 por faixa de 400 a 2199 cumpre as metas', () => {
    expect(PUZZLE_TARGETS).toMatchObject({ total: 500, perBand: 33, perWindow: 20 })
    expect(validatePuzzleTargets(full())).toEqual([])
  })

  it('PUZ-07 menos de 500 quebra-cabeças não cumpre a meta', () => {
    const few = full().slice(0, 499)
    expect(validatePuzzleTargets(few).map((violation) => violation.rule)).toContain('puzzles.total')
  })

  it('PUZ-05 faixa rala ou rating sem um lote por perto não cumprem a meta', () => {
    const thin = full().filter((puzzle) => !(puzzle.rating >= 1300 && puzzle.rating < 1400 && puzzle.id.endsWith('0')))
    expect(validatePuzzleTargets(thin)).toEqual([
      { where: 'puzzles@1300', rule: 'puzzles.band', message: expect.stringContaining('1300 a 1399') },
    ])
    const hole = full().filter((puzzle) => puzzle.rating < 1200 || puzzle.rating >= 1500)
    const found = validatePuzzleTargets(hole).map((violation) => violation.rule)
    expect(found).toContain('puzzles.band')
    expect(found).toContain('puzzles.window')
  })
})

describe('loadContent: quebra-cabeça inválido não carrega', () => {
  function writeContent(puzzles: unknown): string {
    const dir = mkdtempSync(join(tmpdir(), 'pawnly-puzzles-'))
    mkdirSync(join(dir, 'puzzles'))
    writeFileSync(join(dir, 'trail.json'), JSON.stringify({ levels: [] }))
    writeFileSync(join(dir, 'puzzles', 'teste.json'), JSON.stringify(puzzles))
    return dir
  }

  it('PUZ-07 carrega os quebra-cabeças de uma pasta válida', () => {
    expect(loadContent(writeContent([BASE])).puzzles).toEqual([BASE])
  })

  it('PUZ-07 item sem fonte ou sem licença não passa do schema', () => {
    const { license: _license, ...noLicense } = BASE
    expect(() => loadContent(writeContent([noLicense]))).toThrow(/schema/)
    const { source: _source, ...noSource } = BASE
    expect(() => loadContent(writeContent([noSource]))).toThrow(/schema/)
    expect(() => loadContent(writeContent([{ ...BASE, license: 'CC-BY-NC-4.0' }]))).toThrow(/schema/)
  })

  it('PLY-02 falha com a lista de violações quando a solução tem lance ilegal', () => {
    let thrown: unknown
    try {
      loadContent(writeContent([{ ...BASE, solution: ['e2e8', 'd8d1', 'e1e8'] }]))
    } catch (error) {
      thrown = error
    }
    expect(thrown).toBeInstanceOf(ContentError)
    expect((thrown as ContentError).violations.map((violation) => violation.rule)).toEqual(['puzzle.solution_illegal'])
  })
})
