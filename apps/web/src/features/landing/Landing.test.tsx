import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { allTexts, hasText } from '../../lib/i18n'
import { realContent, renderApp } from '../../test/harness'
import { mockMatchMedia } from '../../test/setup'
import { NO_PREFERENCE, parseCss } from '../../ui/testing/css'
import { cloneCommand, OPENINGS, REVIEWED, TOTALS, VARIATIONS } from './data'
import { FreeBoard } from './hero'
import { REPO } from './links'

const HERE = dirname(fileURLToPath(import.meta.url))

afterEach(() => {
  vi.unstubAllGlobals()
})

function section(id: string): HTMLElement {
  const found = document.getElementById(id)
  if (!found) throw new Error(`a página não tem a seção #${id}`)
  return found
}

/** A casa do tabuleiro de uma seção (a página tem vários tabuleiros). */
function squareIn(area: HTMLElement, name: string): HTMLElement {
  const found = area.querySelector<HTMLElement>(`[role="grid"] [data-sq="${name}"]`)
  if (!found) throw new Error(`não há a casa ${name} em #${area.id}`)
  return found
}

function pieceIn(area: HTMLElement, name: string): string | null {
  return area.querySelector(`[data-p="${name}"]`)?.getAttribute('data-piece') ?? null
}

describe('página de apresentação', () => {
  it('UI-01 a apresentação abre em / com o convite e as seções em ordem', async () => {
    const app = await renderApp('/')
    expect(app.path()).toBe('/')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('O clube está aberto. Falta você.')
    const ids = [...document.querySelectorAll('main > section[id]')].map((item) => item.id)
    expect(ids).toEqual([
      'inicio',
      'oque',
      'demo',
      'tem',
      'ajudar',
      'revisao',
      'rodar',
      'roadmap',
      'licenca',
      'comecar',
    ])
    expect(screen.getByRole('contentinfo')).toHaveTextContent('Pawnly, licença MIT.')
  })

  it('UI-01 o topo tem um tabuleiro de verdade e o elenco de seis colegas', async () => {
    await renderApp('/')
    expect(section('inicio').querySelector('[role="grid"]')).not.toBeNull()
    expect(section('inicio').querySelectorAll('.lineup li svg')).toHaveLength(6)
  })

  it('UI-01 toda âncora da página leva a uma seção que existe', async () => {
    await renderApp('/')
    const anchors = [...document.querySelectorAll<HTMLAnchorElement>('.lp a[href^="#"]')]
    expect(anchors.length).toBeGreaterThan(8)
    for (const anchor of anchors) expect(document.querySelector(anchor.getAttribute('href') as string)).not.toBeNull()
  })

  it('UI-01 os botões da apresentação levam ao app, e só a telas que existem', async () => {
    const app = await renderApp('/')
    const footer = within(screen.getByRole('contentinfo'))
    expect(footer.getByRole('link', { name: 'Lições' })).toHaveAttribute('href', '/app/trilha')
    expect(footer.getByRole('link', { name: 'Privacidade' })).toHaveAttribute('href', '/privacidade')
    expect(footer.getByRole('link', { name: 'Licenças' })).toHaveAttribute('href', '/licencas')

    const registered = app.router.routes.flatMap((route) => [
      route.path,
      ...(route.children ?? []).map((child) => (child.index ? route.path : child.path)),
    ])
    const targets = [...document.querySelectorAll<HTMLAnchorElement>('.lp a[href^="/app"]')].map((link) =>
      link.getAttribute('href'),
    )
    expect(targets.length).toBeGreaterThan(8)
    for (const target of targets) expect(registered, `link para ${target}`).toContain(target)

    await app.user.click(within(section('comecar')).getByRole('link', { name: 'Fazer a primeira lição' }))
    expect(app.path()).toBe('/app/trilha')
  })

  it('AUTH-04 "Começar sem conta" abre o app no modo convidado, sem pedir cadastro', async () => {
    const app = await renderApp('/')
    await app.user.click(screen.getByRole('link', { name: 'Começar sem conta' }))
    expect(app.path()).toBe('/app')
    expect(await screen.findByTestId('streak-count')).toHaveTextContent('0')
  })

  it('UI-02 o botão de tema da barra troca entre claro e escuro e a escolha fica guardada', async () => {
    const app = await renderApp('/')
    const root = document.documentElement
    expect(root.hasAttribute('data-theme')).toBe(false)

    await app.user.click(screen.getByRole('button', { name: 'Mudar para tema escuro' }))
    expect(root.getAttribute('data-theme')).toBe('dark')
    expect(localStorage.getItem('pawnly-theme')).toBe('dark')

    await app.user.click(screen.getByRole('button', { name: 'Mudar para tema claro' }))
    expect(root.getAttribute('data-theme')).toBe('light')
    expect(localStorage.getItem('pawnly-theme')).toBe('light')
  })

  it('UI-03 nenhum texto da apresentação fala em protótipo nem traz etiqueta de requisito', () => {
    const texts = Object.entries(allTexts()).filter(([key]) => /^(landing|privacidade|licencas)\./.test(key))
    expect(texts.length).toBeGreaterThan(150)
    const tagged = texts.filter(([, text]) => /prot[oó]tipo/i.test(text) || /\b[A-Z]{2,4}-\d{2}\b/.test(text))
    expect(tagged).toEqual([])
  })

  it('UI-03 toda chave de texto que a apresentação usa tem texto no arquivo de tradução', () => {
    const keys = Object.keys(allTexts())
    const sources = readdirSync(HERE)
      .filter((name) => /\.tsx?$/.test(name) && !name.includes('.test.'))
      .map((name) => readFileSync(join(HERE, name), 'utf8'))
    const used = sources.flatMap((source) => [...source.matchAll(/['"`]((?:landing|core|ui)\.[\w.-]*[\w-])/g)])
    expect(used.length).toBeGreaterThan(50)
    const missing = used
      .map((match) => match[1] as string)
      .filter((key) => !hasText(key) && !keys.some((other) => other.startsWith(`${key}.`)))
    expect(missing).toEqual([])
  })
})

describe('apresentação: só afirma o que o repositório comprova', () => {
  it('UI-01 os totais da página são os do conteúdo', () => {
    const content = realContent()
    expect(TOTALS.lessons).toBe(Object.keys(content.lessons).length)
    expect(TOTALS.openings).toBe(content.openings.length)
    expect(TOTALS.phases).toBe(content.roadmap?.phases.length)
    expect(TOTALS.puzzles).toBe(content.puzzles.length)
  })

  it('AB-38 a folha de revisão tem uma casa por variação, e só marca a que um enxadrista assinou', async () => {
    await renderApp('/')
    const { openings } = realContent()
    expect(OPENINGS.map((item) => [item.variations, item.reviewed])).toEqual(
      openings.map((opening) => [
        opening.variations.length,
        opening.variations.filter((variation) => variation.reviewedBy !== 'revisão automática').length,
      ]),
    )
    const sheet = section('revisao')
    expect(sheet.querySelectorAll('.casas i')).toHaveLength(VARIATIONS)
    expect(sheet.querySelectorAll('.casas i.foi')).toHaveLength(REVIEWED)
    expect(sheet).toHaveTextContent(`${REVIEWED} de ${VARIATIONS}`)
    for (const opening of openings) {
      const nome = opening.name.replace(/^(Abertura|Defesa|Contra a) /, '')
      expect(sheet.textContent?.toLowerCase(), opening.name).toContain(nome.toLowerCase())
    }
  })

  it('AB-42 a página não cita o motor, o serviço de voz nem inteligência artificial', async () => {
    await renderApp('/')
    expect(document.body.textContent).not.toMatch(/stockfish|elevenlabs|speechify|voz gerada|voz de ia|\bIA\b/i)
    expect(within(screen.getByRole('contentinfo')).getByRole('link', { name: 'Licenças' })).toHaveAttribute(
      'href',
      '/licencas',
    )
  })

  it('CLB-11 sem endereço do repositório nenhum link sai do site, e o comando marca o lugar dele', async () => {
    const url = REPO.url
    REPO.url = ''
    try {
      await renderApp('/')
      expect(document.querySelector('.lp a[href^="http"]')).toBeNull()
      expect(screen.getAllByText('Repositório público em breve')).toHaveLength(2)
      expect(section('rodar')).toHaveTextContent('git clone <endereco-do-repositorio> pawnly && cd pawnly')
    } finally {
      REPO.url = url
    }
  })

  it('CLB-11 com o endereço em links.ts os botões viram links e o comando fica completo', async () => {
    const url = 'https://github.com/mateusmetzker/pawnly'
    expect(REPO.url).toBe(url)
    await renderApp('/')
    expect(screen.getByRole('link', { name: 'Abrir o repositório' })).toHaveAttribute('href', url)
    expect(screen.getByRole('link', { name: 'Ver as issues' })).toHaveAttribute('href', `${url}/issues`)
    expect(section('rodar')).toHaveTextContent(cloneCommand(url, ''))
  })
})

describe('apresentação: o lance do dia', () => {
  it('CLB-11 o tabuleiro do lance do dia está na página e joga pelas regras', async () => {
    await renderApp('/')
    expect(section('demo').querySelector('[role="grid"]')).not.toBeNull()
  })

  it('PLY-02 todo tabuleiro da página tem os dois reis', async () => {
    await renderApp('/')
    const boards = [...document.querySelectorAll<HTMLElement>('.lp .bwrap')]
    expect(boards.length).toBeGreaterThanOrEqual(2)
    for (const board of boards) {
      expect(board.querySelectorAll('[data-piece="wk"]'), 'rei branco').toHaveLength(1)
      expect(board.querySelectorAll('[data-piece="bk"]'), 'rei preto').toHaveLength(1)
    }
  })
})

describe('apresentação: Pip e movimento', () => {
  it('MAS-10 todo desenho do Pip e dos colegas é decorativo', async () => {
    await renderApp('/')
    const drawings = [...document.querySelectorAll('.lp svg.pip')]
    expect(drawings.length).toBeGreaterThan(12)
    for (const drawing of drawings) expect(drawing).toHaveAttribute('aria-hidden', 'true')
  })

  it('UI-07 toda animação do CSS da apresentação mora dentro de prefers-reduced-motion: no-preference', () => {
    const sheet = parseCss(readFileSync(join(HERE, 'landing.css'), 'utf8'), 'landing.css')
    const animated = sheet.rules.filter((rule) =>
      Object.keys(rule.decls).some((property) => property === 'animation' || property.startsWith('animation-')),
    )
    expect(animated.length).toBeGreaterThan(5)
    for (const rule of animated) expect(rule.context, rule.selector).toContain(NO_PREFERENCE)
    expect(sheet.keyframes.length).toBeGreaterThan(2)
    for (const frames of sheet.keyframes) expect(frames.context, `@keyframes ${frames.name}`).toContain(NO_PREFERENCE)
    // os blocos que esperam a entrada só ficam invisíveis onde a animação existe
    const hidden = sheet.rules.filter((rule) => rule.decls.opacity === '0' && rule.selector.includes('.rv'))
    expect(hidden.length).toBeGreaterThan(0)
    for (const rule of hidden) expect(rule.context, rule.selector).toContain(NO_PREFERENCE)
  })

  it('UI-07 com movimento reduzido nenhum bloco fica à espera de animação; sem a preferência, entram ao chegar à tela', async () => {
    type Entries = { target: Element; isIntersecting: boolean }[]
    let reveal: (entries: Entries) => void = () => {}
    class FakeObserver {
      constructor(callback: (entries: Entries) => void, options?: { threshold?: number }) {
        // o observador das entradas é o que tem limiar; o outro liga e desliga os laços
        if (options?.threshold !== undefined) reveal = callback
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal('IntersectionObserver', FakeObserver)
    const root = () => document.querySelector('.lp') as HTMLElement

    mockMatchMedia('(prefers-reduced-motion: reduce)', true)
    const reduced = await renderApp('/')
    expect(root().hasAttribute('data-rv')).toBe(false)
    expect(document.querySelectorAll('[data-rvd]')).toHaveLength(0)
    reduced.unmount()

    mockMatchMedia('(prefers-reduced-motion: reduce)', false)
    await renderApp('/')
    expect(root().hasAttribute('data-rv')).toBe(true)
    const first = document.querySelector('#oque .head.rv') as HTMLElement
    expect(first.hasAttribute('data-rvd')).toBe(false)
    act(() => reveal([{ target: first, isIntersecting: true }]))
    expect(first.hasAttribute('data-rvd')).toBe(true)
  })
})

describe('apresentação: o clube', () => {
  it('CLB-11 o tabuleiro do topo joga pelas regras, avisa o que ficou solto e recomeça', async () => {
    const app = await renderApp('/')
    const hero = section('inicio')
    for (const square of ['e2', 'e4', 'd7', 'd5']) await app.user.click(squareIn(hero, square))
    expect(within(hero).getByText('Olha em d5: essa peça pode ser capturada.')).toBeInTheDocument()
    await app.user.click(within(hero).getByRole('button', { name: 'Recomeçar' }))
    expect(pieceIn(hero, 'e2')).toBe('wp')
  })
})

describe('apresentação: o tabuleiro livre termina a partida', () => {
  const move = async (from: string, to: string) => {
    const user = userEvent.setup()
    for (const square of [from, to]) {
      await user.click(document.querySelector(`[role="grid"] [data-sq="${square}"]`) as HTMLElement)
    }
  }

  it('CLB-11 no xeque-mate o Pip anuncia o vencedor, marca o rei, trava o tabuleiro e oferece recomeçar', async () => {
    render(<FreeBoard start="rnb2bkr/pp2R1pp/n7/2pp4/3P1Q2/1KN5/PP4PP/5BN1 w - - 0 1" />)
    await move('f4', 'f7')

    expect(screen.getAllByText('Xeque-mate! As brancas venceram.').length).toBeGreaterThan(0)
    expect(document.querySelector('[data-mate]')).toHaveAttribute('data-mate', 'g8')
    expect(screen.queryByText('Agora as pretas: sua vez de responder.')).toBeNull()
    await move('a7', 'a6')
    expect(document.querySelector('[data-p="a7"]')).not.toBeNull()

    await userEvent.setup().click(screen.getByRole('button', { name: 'Recomeçar' }))
    expect(document.querySelector('[data-mate]')).toBeNull()
    expect(document.querySelector('[data-p="f4"]')).toHaveAttribute('data-piece', 'wq')
  })

  it('CLB-11 o afogamento encerra em empate, sem marcar rei', async () => {
    render(<FreeBoard start="7k/8/5K2/8/8/8/8/6Q1 w - - 0 1" />)
    await move('g1', 'g6')
    expect(screen.getAllByText('Afogamento: sem lance e sem xeque. Empate.').length).toBeGreaterThan(0)
    expect(document.querySelector('[data-mate]')).toBeNull()
  })

  it('UI-05 as coordenadas são desenhadas depois das peças, para nenhuma peça as esconder', () => {
    render(<FreeBoard />)
    const drawn = [...(document.querySelector('svg.board') as SVGElement).querySelectorAll('.pc, .co')]
    const lastPiece = drawn.findLastIndex((node) => node.classList.contains('pc'))
    expect(drawn.findIndex((node) => node.classList.contains('co'))).toBeGreaterThan(lastPiece)
  })
})
