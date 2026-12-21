import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Leitor de CSS para os testes do kit: abre os arquivos de `src/styles` e devolve cada regra com
 * as declarações e os blocos `@media` em volta. Só o que os testes precisam; não é um parser geral.
 */
export const STYLES_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'styles')

export interface CssRule {
  file: string
  /** Um seletor por regra: `a,b{}` vira duas regras. */
  selector: string
  decls: Record<string, string>
  /** Os blocos `@` em volta, de fora para dentro, sem espaços. */
  context: readonly string[]
}

export interface CssKeyframes {
  file: string
  name: string
  context: readonly string[]
}

export interface Stylesheet {
  rules: CssRule[]
  keyframes: CssKeyframes[]
}

export const NO_PREFERENCE = '@media(prefers-reduced-motion:no-preference)'

function squash(text: string): string {
  return text.replace(/\s+/g, '')
}

function splitTop(text: string, separator: string): string[] {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < text.length; i++) {
    const char = text.charAt(i)
    if (char === '(') depth++
    else if (char === ')') depth--
    else if (char === separator && depth === 0) {
      parts.push(text.slice(start, i))
      start = i + 1
    }
  }
  parts.push(text.slice(start))
  return parts.map((part) => part.trim()).filter((part) => part !== '')
}

function parseDecls(body: string): Record<string, string> {
  const decls: Record<string, string> = {}
  for (const decl of splitTop(body, ';')) {
    const colon = decl.indexOf(':')
    if (colon > 0) decls[decl.slice(0, colon).trim()] = decl.slice(colon + 1).trim()
  }
  return decls
}

function closing(css: string, open: number): number {
  let depth = 0
  for (let i = open; i < css.length; i++) {
    const char = css.charAt(i)
    if (char === '{') depth++
    else if (char === '}') {
      depth--
      if (depth === 0) return i
    }
  }
  return css.length
}

function parseBlock(css: string, file: string, context: readonly string[], out: Stylesheet): void {
  let i = 0
  while (i < css.length) {
    const open = css.indexOf('{', i)
    const semicolon = css.indexOf(';', i)
    if (open === -1) return
    if (semicolon !== -1 && semicolon < open) {
      i = semicolon + 1 // @import e afins
      continue
    }
    const prelude = css.slice(i, open).trim()
    const close = closing(css, open)
    const body = css.slice(open + 1, close)
    if (prelude.startsWith('@keyframes')) {
      out.keyframes.push({ file, name: prelude.slice('@keyframes'.length).trim(), context })
    } else if (prelude.startsWith('@media') || prelude.startsWith('@supports')) {
      parseBlock(body, file, [...context, squash(prelude)], out)
    } else if (!prelude.startsWith('@')) {
      const decls = parseDecls(body)
      for (const selector of splitTop(prelude, ',')) out.rules.push({ file, selector, decls, context })
    }
    i = close + 1
  }
}

export function parseCss(css: string, file = 'inline.css'): Stylesheet {
  const out: Stylesheet = { rules: [], keyframes: [] }
  parseBlock(css.replace(/\/\*[\s\S]*?\*\//g, ''), file, [], out)
  return out
}

export function styleFileNames(): string[] {
  return readdirSync(STYLES_DIR)
    .filter((name) => name.endsWith('.css'))
    .sort()
}

export function readStyle(name: string): string {
  return readFileSync(join(STYLES_DIR, name), 'utf8')
}

/** Todas as regras de todos os arquivos de `src/styles`. */
export function loadStyles(): Stylesheet {
  const all: Stylesheet = { rules: [], keyframes: [] }
  for (const name of styleFileNames()) {
    const sheet = parseCss(readStyle(name), name)
    all.rules.push(...sheet.rules)
    all.keyframes.push(...sheet.keyframes)
  }
  return all
}

/** Tokens declarados no `:root` de `tokens.css` (tema claro). */
export function rootTokens(): Record<string, string> {
  const root = parseCss(readStyle('tokens.css'), 'tokens.css').rules.find(
    (rule) => rule.selector === ':root' && rule.context.length === 0,
  )
  return root?.decls ?? {}
}

/**
 * Menor valor, em px, que um comprimento pode ter: `44px` é 44, `var(--tap)` é o token,
 * `max(1.1em,22px)` é 22. Medida relativa (em, %) sozinha não garante nada: 0.
 */
export function minPx(value: string | undefined, tokens: Record<string, string>): number {
  if (value === undefined) return 0
  const text = value.trim()
  const variable = /^var\((--[\w-]+)\)$/.exec(text)
  if (variable?.[1] !== undefined) return minPx(tokens[variable[1]], tokens)
  const max = /^max\((.*)\)$/.exec(text)
  if (max?.[1] !== undefined) return Math.max(...splitTop(max[1], ',').map((part) => minPx(part, tokens)))
  const px = /^(-?\d*\.?\d+)px$/.exec(text)
  return px?.[1] !== undefined ? Number(px[1]) : 0
}
