import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { allTexts } from '../../lib/i18n'
import { renderApp } from '../../test/harness'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', '..')

function read(path: string): string {
  return readFileSync(join(ROOT, path), 'utf8')
}

/** A linha da tabela do THIRD_PARTY que começa por este nome. */
function row(name: string): string {
  const found = read('THIRD_PARTY.md')
    .split('\n')
    .find((line) => line.startsWith(`| ${name}`))
  if (!found) throw new Error(`THIRD_PARTY.md não tem a linha de ${name}`)
  return found
}

describe('arquivos de código aberto', () => {
  it('OSS-01 o repositório traz a LICENSE MIT, o README e o guia CONTRIBUTING', () => {
    expect(read('LICENSE')).toMatch(/^MIT License/)
    expect(read('LICENSE')).toContain('Permission is hereby granted, free of charge')
    expect(read('README.md')).toContain('## Como rodar')
    expect(read('README.md')).toContain('`CONTRIBUTING.md`')
    expect(read('README.md')).toContain('`THIRD_PARTY.md`')
    expect(read('CONTRIBUTING.md')).toContain('licença MIT')
    // DA-15: o guia pede a revisão que o conteúdo ainda não teve
    expect(read('CONTRIBUTING.md')).toContain('Precisamos de enxadristas para revisar')
    expect(read('CONTRIBUTING.md')).toContain('revisão automática')
  })

  it('OSS-01 o THIRD_PARTY lista o Stockfish e cada conteúdo importado, com a licença e a fonte', () => {
    expect(row('Stockfish')).toContain('GPL-3.0')
    expect(row('Stockfish')).toContain('https://github.com/official-stockfish/Stockfish')
    expect(row('Banco de quebra-cabeças do Lichess')).toContain('CC0 1.0')
    expect(row('Banco de quebra-cabeças do Lichess')).toContain('https://database.lichess.org/#puzzles')
    expect(row('Bricolage Grotesque e Figtree')).toContain('SIL Open Font License 1.1')
    expect(row('Bricolage Grotesque e Figtree')).toContain('`apps/web/src/styles/fonts/`')
    expect(
      readdirSync(join(ROOT, 'apps/web/src/styles/fonts')).every((name) =>
        /^(bricolage-grotesque|figtree)-\d+\.ttf$|^OFL\.txt$/.test(name),
      ),
    ).toBe(true)
    // cada peça que um slice documenta em docs/third-party aparece no índice
    const folder = join(ROOT, 'docs/third-party')
    for (const file of existsSync(folder) ? readdirSync(folder) : []) {
      expect(read('THIRD_PARTY.md'), file).toContain(`docs/third-party/${file}`)
    }
  })

  it('OSS-01 toda dependência que vai para produção está no THIRD_PARTY', () => {
    const list = read('THIRD_PARTY.md')
    const names = ['apps/web', 'apps/api', 'packages/core', 'packages/content']
      .flatMap((dir) => Object.keys(JSON.parse(read(`${dir}/package.json`)).dependencies ?? {}))
      .filter((name) => !name.startsWith('@pawnly/'))
    // como cada pacote aparece escrito, quando não é pelo nome do npm
    const written: Record<string, string> = {
      react: 'React e React DOM',
      'react-dom': 'React e React DOM',
      'react-router': 'React Router',
      zod: 'Zod',
      pg: 'node-postgres (`pg`)',
      '@electric-sql/pglite': 'PGlite',
    }
    expect(names.length).toBeGreaterThan(10)
    for (const name of names) {
      const label = written[name] ?? (name.startsWith('workbox-') ? 'Workbox' : name)
      expect(list, name).toContain(label)
    }
  })
})

describe('página de licenças', () => {
  it('OSS-01 /licencas mostra o Pawnly (MIT) e o Stockfish, o Lichess e as fontes com licença e fonte', async () => {
    const app = await renderApp('/licencas')
    expect(app.path()).toBe('/licencas')
    expect(screen.getByRole('heading', { level: 1, name: 'Licenças' })).toBeInTheDocument()
    const block = (title: string) =>
      screen.getByRole('heading', { level: 2, name: title }).closest('section') as HTMLElement
    const links = (title: string) =>
      within(block(title))
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'))

    expect(block('Pawnly')).toHaveTextContent('MIT')
    expect(block('Stockfish')).toHaveTextContent('GPL-3.0')
    expect(links('Stockfish')).toEqual([
      'https://github.com/official-stockfish/Stockfish',
      'https://github.com/nmrugg/stockfish.js',
      '/engine/Copying.txt',
      'https://www.gnu.org/licenses/gpl-3.0.html',
    ])
    expect(block('Banco de quebra-cabeças do Lichess')).toHaveTextContent('CC0 1.0')
    expect(links('Banco de quebra-cabeças do Lichess')).toContain('https://database.lichess.org/#puzzles')
    expect(block('Bricolage Grotesque e Figtree')).toHaveTextContent('SIL Open Font License 1.1')
    // link de fora abre em outra aba, sem entregar a página de origem
    for (const link of screen.getAllByRole('link')) {
      if (!link.getAttribute('href')?.startsWith('http')) continue
      expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    }
  })
})

describe('marcas de serviço fora das telas do produto', () => {
  it('AB-42 nenhum texto da web cita o motor ou a voz gerada, e o aviso da GPL fica em /licencas', async () => {
    const produto = Object.entries(allTexts()).filter(([key]) => !key.startsWith('licencas.'))
    expect(produto.length).toBeGreaterThan(500)
    const marcas = /stockfish|elevenlabs|speechify|voz gerada|voz de ia|voz sintética|inteligência artificial/i
    expect(produto.filter(([, text]) => marcas.test(text))).toEqual([])

    await renderApp('/licencas')
    const aviso = screen.getByRole('heading', { level: 2, name: 'Stockfish' }).closest('section') as HTMLElement
    expect(aviso).toHaveTextContent('GNU General Public License versão 3')
    expect(
      within(aviso)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(expect.arrayContaining(['https://github.com/official-stockfish/Stockfish', '/engine/Copying.txt']))
  })
})
