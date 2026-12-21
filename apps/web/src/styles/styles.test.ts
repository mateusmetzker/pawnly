import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import {
  type CssRule,
  loadStyles,
  minPx,
  NO_PREFERENCE,
  parseCss,
  readStyle,
  rootTokens,
  STYLES_DIR,
  styleFileNames,
} from '../ui/testing/css'

const styles = loadStyles()
const tokens = rootTokens()

function rulesFor(selector: string, context: 'top' | 'any' = 'top'): CssRule[] {
  return styles.rules.filter((rule) => rule.selector === selector && (context === 'any' || rule.context.length === 0))
}

/** O valor que vale para o seletor fora de `@media`: a última declaração ganha. */
function declared(selector: string, property: string): string | undefined {
  let value: string | undefined
  for (const rule of rulesFor(selector)) value = rule.decls[property] ?? value
  return value
}

function isVolt(value: string | undefined): boolean {
  return value !== undefined && /^(#b6ff3b|var\(--volt\))$/i.test(value.trim())
}

function isDark(value: string | undefined): boolean {
  return (
    value !== undefined && /^(#0e0e10|#0c0c0d|var\(--volt-ink\)|var\(--night\)|var\(--night2\))/i.test(value.trim())
  )
}

it('UI-07 toda animação dos estilos mora dentro de prefers-reduced-motion: no-preference', () => {
  const animated = styles.rules.filter((rule) =>
    Object.keys(rule.decls).some((property) => property === 'animation' || property.startsWith('animation-')),
  )
  expect(animated.length).toBeGreaterThan(0)
  for (const rule of animated) {
    expect(rule.context, `${rule.file}: ${rule.selector}`).toContain(NO_PREFERENCE)
  }
  expect(styles.keyframes.length).toBeGreaterThan(0)
  for (const frames of styles.keyframes) {
    expect(frames.context, `${frames.file}: @keyframes ${frames.name}`).toContain(NO_PREFERENCE)
  }
})

it('UI-07 a rolagem suave e o deslize da peça só existem com movimento permitido', () => {
  const smooth = styles.rules.filter((rule) => rule.decls['scroll-behavior'] === 'smooth')
  for (const rule of smooth) expect(rule.context, rule.selector).toContain(NO_PREFERENCE)

  const slide = styles.rules.filter((rule) => rule.selector === '.board .pc.slide')
  expect(slide).toHaveLength(1)
  expect(slide[0]?.context).toContain(NO_PREFERENCE)
  expect(slide[0]?.decls.animation).toContain('pc-slide')
  expect(styles.keyframes.find((frames) => frames.name === 'pc-slide')?.context).toContain(NO_PREFERENCE)
})

it('UI-07 com movimento reduzido nenhuma transição anda', () => {
  const reduce = styles.rules.filter(
    (rule) => rule.selector === '*' && rule.context.includes('@media(prefers-reduced-motion:reduce)'),
  )
  expect(reduce).toHaveLength(1)
  expect(reduce[0]?.decls['transition-duration']).toBe('.01ms!important')
})

it('MAS-11 a respiração e a piscada do Pip só existem com movimento permitido, e em laço lento', () => {
  const pip = parseCss(readStyle('pip.css'), 'pip.css')
  const breathe = pip.rules.filter((rule) => rule.selector === '.pip-b')
  const blink = pip.rules.filter((rule) => rule.selector === '.pip-e')
  expect(breathe).toHaveLength(1)
  expect(blink).toHaveLength(1)
  expect(breathe[0]?.context).toEqual([NO_PREFERENCE])
  expect(blink[0]?.context).toEqual([NO_PREFERENCE])
  expect(breathe[0]?.decls.animation).toMatch(/^pip-breathe 4\.6s .*infinite$/)
  expect(blink[0]?.decls.animation).toMatch(/^pip-blink 5\.2s .*infinite$/)
  for (const name of ['pip-breathe', 'pip-blink']) {
    expect(pip.keyframes.find((frames) => frames.name === name)?.context, name).toEqual([NO_PREFERENCE])
  }
})

it('UI-04 o alvo de toque mínimo do kit é de 44 px', () => {
  expect(tokens['--tap']).toBe('44px')
})

it.each([
  '.btn',
  '.btn.sm',
  '.pbtn',
  '.pbtn.fit',
  '.ib',
  '.abtn',
  '.seg button',
  '.lvl button',
  '.fld',
  '.sw',
  '.les',
  '.tabs a',
  '.sn a',
  '.sbrand',
  '.promo-pc',
])('UI-04 o controle %s tem pelo menos 44 px de altura e de largura no CSS', (selector) => {
  const base = selector.includes('.', 1) && !selector.includes(' ') ? selector.slice(0, selector.indexOf('.', 1)) : null
  const pick = (property: string) => declared(selector, property) ?? (base ? declared(base, property) : undefined)

  expect(minPx(pick('min-height'), tokens), `${selector}: min-height`).toBeGreaterThanOrEqual(44)

  // Largura: ou a largura mínima é de 44 px, ou o recuo dos dois lados já soma 44 px.
  const minWidth = minPx(pick('min-width'), tokens)
  const sides = (pick('padding') ?? '').split(/\s+(?![^(]*\))/)
  const inline = sides.length === 1 ? sides[0] : sides[1]
  const padded = 2 * minPx(inline, tokens)
  expect(Math.max(minWidth, padded), `${selector}: largura mínima`).toBeGreaterThanOrEqual(44)
})

it('UI-04 nenhum estilo do kit fixa um controle abaixo de 44 px de altura mínima', () => {
  for (const rule of styles.rules) {
    const value = rule.decls['min-height']
    if (value === undefined || !/px|--tap/.test(value)) continue
    expect(minPx(value, tokens), `${rule.file}: ${rule.selector}`).toBeGreaterThanOrEqual(44)
  }
})

it('UI-04 as casas do tabuleiro seguem a largura da tela: de borda a borda no celular, 44 px a partir de 360 px', () => {
  // DA-13: oito casas de 44 px não cabem em 320 px, então a casa não tem tamanho fixo.
  expect(declared('.bwrap', 'width')).toBe('100%')
  for (const rule of styles.rules.filter((item) => item.selector.startsWith('.bsq'))) {
    expect(Object.keys(rule.decls), rule.selector).not.toEqual(expect.arrayContaining(['width']))
    expect(Object.keys(rule.decls), rule.selector).not.toEqual(expect.arrayContaining(['min-width']))
  }
  const bleed = rulesFor('.shell-main .bwrap:not(.inset)', 'any')
  expect(bleed).toHaveLength(1)
  expect(bleed[0]?.context).toEqual(['@media(max-width:599px)'])
  expect(bleed[0]?.decls['margin-inline']).toBe('calc(var(--page-pad,0px)*-1)')
  expect(bleed[0]?.decls['max-width']).toBe('none')
  // O recuo que o tabuleiro desfaz é o mesmo que a casca aplica.
  expect(declared('.shell-main', 'padding')).toContain('var(--page-pad)')
  expect(360 / 8).toBeGreaterThanOrEqual(44)
})

it('UI-01 os tokens são os do design system: chão #ebebed, Ink, Volt e a fonte Outfit', () => {
  expect(tokens['--bg']).toBe('#ebebed')
  expect(tokens['--ink']).toBe('#0e0e10')
  expect(tokens['--volt']).toBe('#b6ff3b')
  expect(tokens['--surf']).toBe('rgba(255,255,255,.62)')
  expect(tokens['--font']).toMatch(/^"Outfit"/)
  expect(declared('body', 'background')).toBe('var(--bg)')
  expect(declared('.glass', 'backdrop-filter')).toContain('blur(22px)')
  for (const pill of ['.btn', '.pbtn', '.tag', '.pill', '.fld']) {
    expect(declared(pill, 'border-radius'), pill).toBe('999px')
  }
})

it('UI-01 a fonte Outfit vem de arquivos da própria origem, nos quatro pesos', () => {
  const fonts = readStyle('fonts.css')
  const urls = [...fonts.matchAll(/url\(([^)]+)\)/g)].map((match) => match[1] ?? '')
  expect(urls).toHaveLength(4)
  for (const url of urls) {
    expect(url).toMatch(/^\.\/fonts\/outfit-(400|500|600|700)\.ttf$/)
    expect(existsSync(join(STYLES_DIR, url)), url).toBe(true)
  }
  for (const name of styleFileNames()) {
    expect(readStyle(name), name).not.toMatch(/https?:\/\//)
  }
})

it('UI-01 Volt nunca é cor de texto sobre fundo claro: só aparece como cor em cima de fundo escuro', () => {
  const asText = styles.rules.filter((rule) => isVolt(rule.decls.color))
  expect(asText.length).toBeGreaterThan(0)
  for (const rule of asText) {
    const ownBackground = rule.decls.background ?? rule.decls['background-color']
    const parent = rule.selector.includes(' ') ? rule.selector.slice(0, rule.selector.lastIndexOf(' ')) : null
    const parentBackground = parent === null ? undefined : declared(parent, 'background')
    expect(isDark(ownBackground) || isDark(parentBackground), `${rule.file}: ${rule.selector}`).toBe(true)
  }
})

it('UI-01 o ícone Volt do quadrado Ink sempre vem com o fundo Ink, nos dois temas', () => {
  // --ik-fg é Volt no claro (sobre --ik Ink) e Ink no escuro (sobre --ik Volt): o par nunca se separa.
  const blocks = parseCss(readStyle('tokens.css'), 'tokens.css').rules.filter((rule) => '--ik-fg' in rule.decls)
  expect(blocks.length).toBeGreaterThanOrEqual(4)
  for (const block of blocks) {
    const pair = [block.decls['--ik'], block.decls['--ik-fg']]
    expect([
      ['#0e0e10', '#b6ff3b'],
      ['#b6ff3b', '#0e0e10'],
    ]).toContainEqual(pair)
  }
  const users = styles.rules.filter((rule) => rule.decls.color === 'var(--ik-fg)')
  expect(users.length).toBeGreaterThan(0)
  for (const rule of users) {
    expect(rule.decls.background, `${rule.file}: ${rule.selector}`).toBe('var(--ik)')
  }
})

it('UI-02 os tokens têm tema claro e escuro: seguem o sistema e obedecem a data-theme', () => {
  const sheet = parseCss(readStyle('tokens.css'), 'tokens.css')
  const system = sheet.rules.find((rule) => rule.selector === ':root:not([data-theme=light])')
  const dark = sheet.rules.find((rule) => rule.selector === '[data-theme=dark]')
  const light = sheet.rules.find((rule) => rule.selector === '[data-theme=light]')
  expect(system?.context).toEqual(['@media(prefers-color-scheme:dark)'])
  expect(dark?.decls['--bg']).toBe('#0e0e10')
  expect(dark?.decls['--ink']).toBe('#f3f3f4')
  expect(dark?.decls['color-scheme']).toBe('dark')
  expect(light?.decls['--bg']).toBe(tokens['--bg'])
  expect(light?.decls['color-scheme']).toBe('light')
  // Seguir o sistema e escolher "escuro" dão os mesmos valores.
  expect(system?.decls).toEqual(dark?.decls)
  // O tema troca valor de token, nunca cria token: todo token escuro existe no claro.
  for (const name of Object.keys(dark?.decls ?? {})) {
    if (name.startsWith('--')) expect(tokens[name], name).toBeDefined()
  }
})
