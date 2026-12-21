import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { expect, it, vi } from 'vitest'
import { parseCss, readStyle } from '../testing/css'
import { PIP_MOODS, Pip, PipCelebration, PipEmpty, PipSay, PipVisibilityContext } from './index'

const VOLT = /#b6ff3b|var\(--volt\)/i

function drawing(container: HTMLElement): SVGSVGElement | null {
  return container.querySelector('svg.pip')
}

function withoutPip(children: ReactNode) {
  return <PipVisibilityContext.Provider value={false}>{children}</PipVisibilityContext.Provider>
}

/** Os traços de um desenho, um por linha: etiqueta e atributos em ordem, para comparar dois SVGs. */
function strokes(root: Element): string[] {
  return [...root.children].flatMap((node) => {
    const attributes = [...node.attributes]
      .map((attribute) => `${attribute.name}=${attribute.value}`)
      .sort()
      .join(' ')
    return [`${node.tagName.toLowerCase()} ${attributes}`, ...strokes(node).map((line) => `  ${line}`)]
  })
}

it('MAS-02 o Pip tem as seis expressões: feliz, pensando, errou, vitória, sono e piscando', () => {
  expect([...PIP_MOODS].sort()).toEqual(['errou', 'feliz', 'pensando', 'piscando', 'sono', 'vitoria'])
  const drawings = PIP_MOODS.map((mood) => {
    const { container, unmount } = render(<Pip mood={mood} />)
    const svg = drawing(container)
    expect(svg, mood).not.toBeNull()
    expect(container.querySelector('.mas')?.getAttribute('data-pip')).toBe(mood)
    const html = svg?.innerHTML ?? ''
    unmount()
    return html
  })
  // Cada expressão é um desenho diferente das outras cinco.
  expect(new Set(drawings).size).toBe(6)
})

it('MAS-02 a vitória usa a coroa e o erro vem com o curativo de incentivo', () => {
  const crown = 'M42 16L45 2l8 8 7-10 7 10 8-8 3 14z'
  const win = render(<Pip mood="vitoria" />)
  expect(win.container.querySelector(`path[d="${crown}"]`)?.getAttribute('class')).toBe('pv pvs')
  win.unmount()
  for (const mood of PIP_MOODS.filter((item) => item !== 'vitoria')) {
    const other = render(<Pip mood={mood} />)
    expect(other.container.querySelector(`path[d="${crown}"]`), mood).toBeNull()
    other.unmount()
  }
  const miss = render(<Pip mood="errou" />)
  expect(miss.container.querySelector('rect.pv[transform="rotate(-28 42 20)"]')).not.toBeNull()
})

it('MAS-01 o Pip é um peão em SVG: cabeça redonda, colarinho, corpo e base, iguais nas seis expressões', () => {
  for (const mood of PIP_MOODS) {
    const { container, unmount } = render(<Pip mood={mood} />)
    const svg = drawing(container)
    expect(svg?.getAttribute('viewBox')).toBe('0 0 120 132')
    expect(svg?.querySelector('circle.pb[cx="60"][cy="35"][r="22"]'), `${mood}: cabeça`).not.toBeNull()
    expect(svg?.querySelector('path.pb[d^="M46 60h28"]'), `${mood}: corpo`).not.toBeNull()
    expect(svg?.querySelector('rect.pb[y="106"][width="78"]'), `${mood}: base`).not.toBeNull()
    expect(svg?.querySelector('rect.pv[y="56"][width="54"]'), `${mood}: colarinho`).not.toBeNull()
    unmount()
  }
})

it('MAS-01 o corpo do Pip é Ink (claro no tema escuro) e o Volt entra só como preenchimento', () => {
  const sheet = parseCss(readStyle('pip.css'), 'pip.css')
  const value = (selector: string, property: string) =>
    sheet.rules.find((rule) => rule.selector === selector && rule.context.length === 0)?.decls[property]

  // O corpo segue o token de tinta, que o tema escuro troca por um tom claro.
  expect(value('.pb', 'fill')).toBe('var(--pip-body)')
  expect(value('.pip', '--pip-body')).toBe('var(--ink)')
  // Volt: só em `fill`. Nenhum traço, cor de texto ou fundo do Pip é Volt.
  expect(value('.pv', 'fill')).toBe('#b6ff3b')
  for (const rule of sheet.rules) {
    for (const [property, declared] of Object.entries(rule.decls)) {
      if (VOLT.test(declared) && rule.selector !== '.say.ok') {
        expect(property, `${rule.selector} { ${property}: ${declared} }`).toBe('fill')
      }
    }
  }
  // O balão do acerto é fundo Volt com texto Ink, nunca texto Volt.
  expect(value('.say.ok', 'background')).toBe('var(--volt)')
  expect(value('.say.ok', 'color')).toBe('var(--volt-ink)')

  // No desenho, nenhuma cor vem escrita no elemento: tudo passa pelas classes acima.
  for (const mood of PIP_MOODS) {
    const { container, unmount } = render(<Pip mood={mood} />)
    for (const node of container.querySelectorAll('svg.pip *')) {
      for (const name of ['fill', 'stroke', 'color', 'style']) {
        expect(node.getAttribute(name), `${mood}: <${node.tagName} ${name}>`).toBeNull()
      }
    }
    unmount()
  }
})

it('MAS-10 o desenho do Pip é decorativo (aria-hidden) e a frase fica em texto, como status', () => {
  const { container } = render(<PipSay mood="feliz">Muito bem, o cavalo ataca o peão em e5!</PipSay>)
  const svg = drawing(container)
  expect(svg).toHaveAttribute('aria-hidden', 'true')
  expect(svg).toHaveAttribute('focusable', 'false')
  const status = screen.getByRole('status')
  expect(status).toHaveTextContent('Muito bem, o cavalo ataca o peão em e5!')
  // A frase é texto de verdade dentro do status, não um rótulo do desenho.
  expect(svg?.querySelector('title, desc, text')).toBeNull()
  expect(svg).not.toHaveAttribute('aria-label')
})

it('MAS-10 todo desenho do Pip do kit sai com aria-hidden, em qualquer componente', () => {
  const { container } = render(
    <>
      <Pip mood="sono" size="lg" />
      <PipSay mood="pensando">Quase lá.</PipSay>
      <PipEmpty mood="piscando" text="Nenhuma partida por aqui ainda." action={{ label: 'Jogar' }} />
      <PipCelebration celebration={{ kind: 'level_up' }} />
    </>,
  )
  const drawings = container.querySelectorAll('svg.pip')
  expect(drawings).toHaveLength(4)
  for (const svg of drawings) expect(svg).toHaveAttribute('aria-hidden', 'true')
  expect(screen.getAllByRole('status')).toHaveLength(3)
})

it('MAS-13 com "Mostrar o Pip" desligado o desenho some e a frase continua em texto', () => {
  const { container } = render(
    withoutPip(
      <>
        <Pip mood="feliz" />
        <PipSay mood="errou">Não foi dessa vez, tente de novo.</PipSay>
        <PipEmpty text="Ainda não tem nada por aqui." action={{ label: 'Fazer a primeira lição' }} />
        <PipCelebration celebration="trail_level_done" text="Você virou rei do Iniciante, que conquista!" />
      </>,
    ),
  )
  expect(container.querySelector('svg.pip')).toBeNull()
  expect(container.querySelector('.mas')).toBeNull()
  const sentences = screen.getAllByRole('status').map((node) => node.textContent)
  expect(sentences).toEqual([
    'Não foi dessa vez, tente de novo.',
    'Ainda não tem nada por aqui.',
    'Você virou rei do Iniciante, que conquista!',
  ])
  expect(screen.getByRole('button', { name: 'Fazer a primeira lição' })).toBeInTheDocument()
})

it('MAS-13 com o ajuste ligado (o padrão) o desenho aparece junto da frase', () => {
  const { container } = render(<PipSay mood="feliz">Quando quiser, o cavalo espera você no passo 2.</PipSay>)
  expect(drawing(container)).not.toBeNull()
  expect(screen.getByRole('status')).toHaveTextContent('Quando quiser, o cavalo espera você no passo 2.')
})

it('MAS-08 o estado vazio mostra o Pip, uma frase que diz o porquê e um botão de ação', () => {
  const onClick = vi.fn()
  const { container } = render(
    <PipEmpty
      mood="piscando"
      text="Nenhuma partida por aqui ainda, vamos jogar a primeira?"
      action={{ label: 'Jogar contra o computador', onClick }}
    />,
  )
  expect(container.querySelectorAll('svg.pip')).toHaveLength(1)
  expect(container.querySelector('.mas')?.getAttribute('data-pip')).toBe('piscando')
  expect(screen.getAllByRole('status')).toHaveLength(1)
  expect(screen.getByRole('status')).toHaveTextContent('Nenhuma partida por aqui ainda, vamos jogar a primeira?')
  const buttons = screen.getAllByRole('button')
  expect(buttons).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'Jogar contra o computador' }))
  expect(onClick).toHaveBeenCalledTimes(1)
})

it('MAS-06 a comemoração mostra o Pip vitória, de coroa, com a frase', () => {
  const { container } = render(<PipCelebration celebration={{ kind: 'level_up', level: 3 }} />)
  expect(container.querySelector('.mas')?.getAttribute('data-pip')).toBe('vitoria')
  expect(container.querySelector('path[d="M42 16L45 2l8 8 7-10 7 10 8-8 3 14z"]')).not.toBeNull()
  expect(screen.getByRole('status')).toHaveTextContent('Você subiu de nível, que conquista!')
})

it('MAS-06 a comemoração de nível da trilha tem a frase dela, e a frase de quem chama vale mais', () => {
  const first = render(<PipCelebration celebration={{ kind: 'trail_level_done', levelId: 'iniciante' }} />)
  expect(screen.getByRole('status')).toHaveTextContent('Você fechou um nível da trilha, que conquista!')
  first.unmount()
  render(<PipCelebration celebration="level_up" text="Você chegou ao nível 3, Praticante!" />)
  expect(screen.getByRole('status')).toHaveTextContent('Você chegou ao nível 3, Praticante!')
})

it('MAS-06 sem comemoração nada é desenhado, e o botão de seguir avisa quem chama', () => {
  const none = render(<PipCelebration celebration={null} />)
  expect(none.container).toBeEmptyDOMElement()
  none.unmount()
  const onClose = vi.fn()
  render(<PipCelebration celebration={{ kind: 'level_up' }} onClose={onClose} />)
  fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
  expect(onClose).toHaveBeenCalledTimes(1)
})

it('MAS-11 o desenho traz o grupo que respira e os olhos que piscam, sem animação escrita no elemento', () => {
  const { container } = render(<Pip mood="feliz" />)
  const svg = drawing(container)
  // A animação vem só das classes, e o CSS delas mora em prefers-reduced-motion: no-preference.
  expect(svg?.querySelectorAll('g.pip-b')).toHaveLength(1)
  expect(svg?.querySelectorAll('g.pip-e')).toHaveLength(1)
  expect(svg?.querySelector('animate, animateTransform, animateMotion, set')).toBeNull()
  expect(svg?.innerHTML).not.toMatch(/animation|style=/)
})

it('MAS-12 o Pip é um arquivo do repositório, sem imagem externa, e o componente desenha os mesmos traços', () => {
  const file = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'pip.svg'), 'utf8')
  // Nenhum pedido de rede: nada de imagem, folha de estilo ou link para fora.
  expect(file).not.toMatch(/<image|<script|@import|url\(|href="(?!#)/)
  const sheet = new DOMParser().parseFromString(file, 'image/svg+xml')
  for (const mood of PIP_MOODS) {
    const symbol = sheet.querySelector(`symbol[id="pip-${mood}"]`)
    expect(symbol, `pip.svg: #pip-${mood}`).not.toBeNull()
    const { container, unmount } = render(<Pip mood={mood} />)
    const svg = drawing(container)
    expect(svg?.getAttribute('viewBox')).toBe(symbol?.getAttribute('viewBox'))
    expect(svg === null ? [] : strokes(svg), mood).toEqual(symbol === null ? [] : strokes(symbol))
    unmount()
  }
})
