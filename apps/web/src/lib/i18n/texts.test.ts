import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PIP_SENTENCE_MAX, toneProblem } from '@pawnly/core'
import { parseSync } from 'vite'
import { describe, expect, it } from 'vitest'
import { allTexts } from './index'

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

function walk(dir: string, found: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path, found)
    else found.push(path)
  }
  return found
}

/** Uma frase do Pip é todo texto cuja chave tem o segmento `pip` (convenção de `lib/i18n`). */
function isPipSentence(key: string): boolean {
  return key.split('.').includes('pip')
}

describe('os textos da interface', () => {
  const texts = Object.entries(allTexts())

  it('MAS-03 toda frase do Pip tem no máximo 100 caracteres', () => {
    const sentences = texts.filter(([key]) => isPipSentence(key))
    expect(sentences.length).toBeGreaterThan(0)
    const long = sentences
      .filter(([, text]) => text.length > PIP_SENTENCE_MAX)
      .map(([key, text]) => `${key} (${text.length})`)
    expect(long).toEqual([])
  })

  it('MAS-04 nenhum texto da interface usa culpa, ameaça ou urgência', () => {
    const problems = texts.flatMap(([key, text]) => {
      const problem = toneProblem(text)
      return problem ? [`${key}: ${problem}`] : []
    })
    expect(problems).toEqual([])
  })

  it('MAS-04 a regra de tom reconhece as expressões que o Pip nunca usa e deixa passar as dele', () => {
    for (const bad of [
      'Você vai perder a sequência!',
      'Não perca o dia de hoje.',
      'Última chance de manter a sequência.',
      'Corra, falta pouco!',
      'Que vergonha, errou de novo.',
      'Você errou.',
    ]) {
      expect(toneProblem(bad), bad).not.toBeNull()
    }
    for (const good of [
      'Não foi dessa vez, tente de novo.',
      'Quase lá, pense em dois passos para frente e um para o lado.',
      'Hoje ainda não teve lance, um quebra-cabeça rápido segue a sequência.',
      'Muito bem, o cavalo ataca o peão em e5!',
    ]) {
      expect(toneProblem(good), good).toBeNull()
    }
  })
})

interface Node {
  type?: string
  start?: number
  [key: string]: unknown
}

const TEXT_ATTRIBUTES = new Set(['aria-label', 'aria-description', 'aria-placeholder', 'placeholder', 'title', 'alt'])
const HAS_LETTER = /\p{L}/u

/** Os textos escritos direto no TSX: texto solto entre tags e atributos de texto com valor fixo. */
function hardcodedTexts(file: string, source: string): string[] {
  const parsed = parseSync(file, source) as unknown as { program: Node; errors: unknown[] }
  if (parsed.errors.length > 0) throw new Error(`não consegui ler ${file}`)
  const found: string[] = []
  const line = (offset: number | undefined) => source.slice(0, offset ?? 0).split('\n').length
  const report = (node: Node, text: string) => found.push(`${file}:${line(node.start)} ${JSON.stringify(text.trim())}`)

  const literalOf = (node: Node | null | undefined): string | null => {
    if (!node) return null
    if (node.type === 'Literal' && typeof node.value === 'string') return node.value
    if (node.type === 'TemplateLiteral') {
      return (node.quasis as { value: { cooked: string } }[]).map((quasi) => quasi.value.cooked).join('')
    }
    if (node.type === 'JSXExpressionContainer') return literalOf(node.expression as Node)
    return null
  }

  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const item of node) visit(item)
      return
    }
    if (node === null || typeof node !== 'object') return
    const current = node as Node
    if (current.type === 'JSXText' && HAS_LETTER.test(String(current.value))) report(current, String(current.value))
    if (current.type === 'JSXAttribute') {
      const name = (current.name as { name?: string }).name ?? ''
      const text = literalOf(current.value as Node)
      if (TEXT_ATTRIBUTES.has(name) && text !== null && HAS_LETTER.test(text)) report(current, `${name}="${text}"`)
    }
    if (current.type === 'JSXElement' || current.type === 'JSXFragment') {
      for (const child of current.children as Node[]) {
        if (child.type !== 'JSXExpressionContainer') continue
        const text = literalOf(child)
        if (text !== null && HAS_LETTER.test(text)) report(child, text)
      }
    }
    for (const [key, value] of Object.entries(current)) {
      if (key !== 'type') visit(value)
    }
  }
  visit(parsed.program)
  return found
}

describe('texto fora dos arquivos de tradução', () => {
  it('UI-03 nenhuma tela ou componente tem texto solto, aria-label, placeholder, title ou alt escrito no código', () => {
    const files = walk(SRC).filter(
      (file) => file.endsWith('.tsx') && !file.endsWith('.test.tsx') && !relative(SRC, file).startsWith('test'),
    )
    expect(files.length).toBeGreaterThan(10)
    const found = files.flatMap((file) => hardcodedTexts(relative(SRC, file), readFileSync(file, 'utf8')))
    expect(found).toEqual([])
  })

  it('UI-03 a varredura acha texto solto, atributo de texto e texto entre chaves', () => {
    const source = [
      'export const A = () => (',
      '  <div title="Dica" aria-label={"Fechar"} className="card">',
      '    Olá {"mundo"} <img alt="" src={x} /> <b>{t("chave")}</b> <input placeholder={`Digite $' + '{x}`} />',
      '  </div>',
      ')',
    ].join('\n')
    const found = hardcodedTexts('exemplo.tsx', source)
    // a ordem em que a árvore é percorrida não importa; os cinco achados, sim
    expect([...found].sort()).toEqual(
      [
        'exemplo.tsx:2 "title=\\"Dica\\""',
        'exemplo.tsx:2 "aria-label=\\"Fechar\\""',
        'exemplo.tsx:2 "Olá"',
        'exemplo.tsx:3 "mundo"',
        'exemplo.tsx:3 "placeholder=\\"Digite \\""',
      ].sort(),
    )
  })

  it('UI-03 a varredura não confunde código com texto', () => {
    const source = [
      'export function B({ items }: { items: Array<string> }) {',
      '  const big = items.length > 3 && items.length < 9',
      '  return <ul className="les2 one" data-k="home">{items.map((item) => <li key={item}>{t(item)} · 12</li>)}</ul>',
      '}',
    ].join('\n')
    expect(hardcodedTexts('exemplo.tsx', source)).toEqual([])
  })
})
