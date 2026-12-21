import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { expect, it, vi } from 'vitest'
import { parseCss, readStyle } from '../testing/css'
import { PIP_MOODS, Pip, PipCelebration, PipEmpty, PipSay, PipVisibilityContext } from './index'

const CYAN = /#3ba6f1|var\(--cy\)/i

function drawing(container: HTMLElement): SVGSVGElement | null {
  return container.querySelector('svg.pip')
}

function withoutPip(children: ReactNode) {
  return <PipVisibilityContext.Provider value={false}>{children}</PipVisibilityContext.Provider>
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

/** As camadas de imagem de um desenho, de trás para a frente. */
const layers = (root: Element | null): string[] =>
  [...(root?.querySelectorAll('image') ?? [])].map((node) => node.getAttribute('data-layer') ?? '')

it('MAS-02 cada expressão tem o seu rosto: a coroa é só da vitória, o curativo só do erro', () => {
  for (const mood of PIP_MOODS) {
    const { container, unmount } = render(<Pip mood={mood} />)
    expect(layers(drawing(container)).filter((name) => name.startsWith('rosto-'))).toEqual([`rosto-${mood}`])
    unmount()
  }
})

it('MAS-01 o Pip é o mesmo peão de pelúcia nas seis expressões: sombra e corpo, depois o rosto', () => {
  for (const mood of PIP_MOODS) {
    const { container, unmount } = render(<Pip mood={mood} />)
    const svg = drawing(container)
    expect(svg?.getAttribute('viewBox')).toBe('0 0 120 132')
    expect(layers(svg).slice(0, 2), mood).toEqual(['sombra', 'base'])
    unmount()
  }
})

it('MAS-01 a folha do Pip não traz azul de outro sistema, e o balão do acerto segue com texto em tinta', () => {
  const sheet = parseCss(readStyle('pip.css'), 'pip.css')
  const value = (selector: string, property: string) =>
    sheet.rules.find((rule) => rule.selector === selector && rule.context.length === 0)?.decls[property]
  for (const rule of sheet.rules) {
    for (const [property, declared] of Object.entries(rule.decls)) {
      expect(declared, `${rule.selector} { ${property} }`).not.toMatch(CYAN)
    }
  }
  expect(value('.say.ok', 'background')).toBe('var(--wash)')
  expect(value('.say.ok', 'color')).toBe('var(--ink)')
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
  expect(layers(drawing(container))).toContain('rosto-vitoria')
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

it('MAS-12 toda camada do Pip é um arquivo do repositório, sem imagem de fora', () => {
  const dir = join(dirname(fileURLToPath(import.meta.url)), 'img')
  for (const mood of PIP_MOODS) {
    const { container, unmount } = render(<Pip mood={mood} />)
    for (const node of container.querySelectorAll('image')) {
      expect(node.getAttribute('href')).not.toMatch(/^https?:/)
      expect(existsSync(join(dir, `${node.getAttribute('data-layer')}.webp`))).toBe(true)
    }
    unmount()
  }
})
