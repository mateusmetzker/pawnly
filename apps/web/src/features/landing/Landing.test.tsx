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
import { FreeBoard } from './clube'

const HERE = dirname(fileURLToPath(import.meta.url))

afterEach(() => {
  vi.unstubAllGlobals()
})

function section(id: string): HTMLElement {
  const found = document.getElementById(id)
  if (!found) throw new Error(`a página não tem a seção #${id}`)
  return found
}

/** Abre a aba da tela e devolve o painel dela. */
async function open(app: Awaited<ReturnType<typeof renderApp>>, tab: string, id: string): Promise<HTMLElement> {
  const tabs = within(screen.getByRole('tablist', { name: 'Telas do app' }))
  await app.user.click(tabs.getByRole('tab', { name: new RegExp(`^${tab}`) }))
  return section(id)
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

/** As peças desenhadas no tabuleiro da seção, como `casa:peça`, em ordem. */
function boardOf(area: HTMLElement): string {
  return [...area.querySelectorAll('[data-p]')]
    .map((piece) => `${piece.getAttribute('data-p')}:${piece.getAttribute('data-piece')}`)
    .sort()
    .join(' ')
}

describe('página de apresentação', () => {
  it('UI-01 a apresentação abre em / com as seções do protótipo aprovado, na mesma ordem', async () => {
    const app = await renderApp('/')
    expect(app.path()).toBe('/')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Aprenda xadrez, um lance de cada vez.')

    const ids = [...document.querySelectorAll('main > section[id]')].map((item) => item.id)
    expect(ids).toEqual([
      'inicio',
      'licao',
      'aula',
      'aberturas',
      'trilha-s',
      'lance',
      'desktop',
      'colegas',
      'mascote',
      'como',
      'duvidas',
      'codigo',
      'comecar',
    ])
    // o que o protótipo tem em cada trecho: sete telas em abas, oito janelas de desktop, seis expressões
    // do Pip, três estados vazios, a tabela de convidado e conta, sete dúvidas e o rodapé
    const tabs = within(screen.getByRole('tablist', { name: 'Telas do app' })).getAllByRole('tab')
    expect(tabs.map((tab) => tab.getAttribute('aria-controls'))).toEqual([
      'trilha',
      'puzzle-s',
      'abertura',
      'partida',
      'progresso',
      'instalar',
      'vazios',
    ])
    expect(section('mascote').querySelectorAll('.pcd')).toHaveLength(6)
    expect(section('desktop').querySelectorAll('.win')).toHaveLength(8)
    expect(section('vazios').querySelectorAll('.trio .iph')).toHaveLength(3)
    expect(section('como').querySelectorAll('tbody tr')).toHaveLength(6)
    expect(section('duvidas').querySelectorAll('details')).toHaveLength(7)
    expect(screen.getByRole('contentinfo')).toHaveTextContent('Pawnly, licença MIT.')
  })

  it('UI-01 as telas de exemplo vêm nas molduras do protótipo: celulares e janelas com a barra lateral', async () => {
    const app = await renderApp('/')
    // o topo tem um tabuleiro de verdade, que se joga
    expect(section('inicio').querySelector('[role="grid"]')).not.toBeNull()
    // cada janela de desktop tem a barra lateral com o item da tela marcado
    const desktop = within(screen.getByRole('tablist', { name: 'Telas de desktop' }))
    await app.user.click(desktop.getByRole('tab', { name: 'Lição' }))
    expect(within(section('d-licao')).getByRole('link', { name: 'Trilha' })).toHaveAttribute('aria-current', 'page')
    await app.user.click(desktop.getByRole('tab', { name: 'Progresso' }))
    expect(within(section('d-progresso')).getByRole('link', { name: 'Progresso' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('UI-03 nenhum texto da apresentação fala em protótipo nem traz etiqueta de requisito', () => {
    const texts = Object.entries(allTexts()).filter(([key]) => /^(landing|privacidade|licencas)\./.test(key))
    expect(texts.length).toBeGreaterThan(300)
    const tagged = texts.filter(([, text]) => /prot[oó]tipo/i.test(text) || /\b[A-Z]{2,4}-\d{2}\b/.test(text))
    expect(tagged).toEqual([])
  })

  it('UI-03 toda chave de texto que a apresentação usa tem texto no arquivo de tradução', () => {
    const keys = Object.keys(allTexts())
    const sources = readdirSync(HERE)
      .filter((name) => /\.tsx?$/.test(name) && !name.includes('.test.'))
      .map((name) => readFileSync(join(HERE, name), 'utf8'))
    const used = sources.flatMap((source) => [...source.matchAll(/['"`]((?:landing|core|ui)\.[\w.-]*[\w-])/g)])
    expect(used.length).toBeGreaterThan(150)
    // a chave inteira, ou o começo de uma família de chaves (`landing.lesson.steps.` + número)
    const missing = used
      .map((match) => match[1] as string)
      .filter((key) => !hasText(key) && !keys.some((other) => other.startsWith(`${key}.`)))
    expect(missing).toEqual([])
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

  it('UI-02 cada janela de desktop troca o próprio tema sem mexer no da página', async () => {
    const app = await renderApp('/')
    const home = section('d-home')
    expect(home).toHaveAttribute('data-theme', 'light')
    await app.user.click(within(home).getByRole('button', { name: 'Tema escuro nesta janela' }))
    expect(home).toHaveAttribute('data-theme', 'dark')
    expect(within(home).getByRole('button', { name: 'Tema claro nesta janela' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
    expect(section('d-licao')).toHaveAttribute('data-theme', 'dark')
  })

  it('AUTH-04 "Começar sem conta" abre o app no modo convidado, sem pedir cadastro', async () => {
    const app = await renderApp('/')
    await app.user.click(screen.getByRole('link', { name: 'Começar sem conta' }))
    expect(app.path()).toBe('/app')
    expect(await screen.findByTestId('streak-count')).toHaveTextContent('0')
  })

  it('UI-01 os botões da apresentação levam ao app, e só a telas que existem', async () => {
    const app = await renderApp('/')
    const footer = within(screen.getByRole('contentinfo'))
    expect(screen.getByRole('link', { name: 'Começar' })).toHaveAttribute('href', '/app')
    const last = within(section('comecar')).getByRole('link', { name: 'Fazer a primeira lição' })
    expect(last).toHaveAttribute('href', '/app/trilha')
    expect(footer.getByRole('link', { name: 'Lições' })).toHaveAttribute('href', '/app/trilha')
    expect(footer.getByRole('link', { name: 'Privacidade' })).toHaveAttribute('href', '/privacidade')
    expect(footer.getByRole('link', { name: 'Licenças' })).toHaveAttribute('href', '/licencas')

    // toda tela do app para onde a página aponta está registrada: nenhum botão leva a "página não existe"
    const registered = app.router.routes.flatMap((route) => [
      route.path,
      ...(route.children ?? []).map((child) => (child.index ? route.path : child.path)),
    ])
    const targets = [...document.querySelectorAll<HTMLAnchorElement>('.lp a[href^="/app"]')].map((link) =>
      link.getAttribute('href'),
    )
    expect(targets.length).toBeGreaterThan(8)
    for (const target of targets) expect(registered, `link para ${target}`).toContain(target)

    await app.user.click(last)
    expect(app.path()).toBe('/app/trilha')
  })
})

describe('apresentação: demonstrações ao vivo, com as regras do core', () => {
  it('PLY-02 toda posição das demonstrações tem os dois reis', async () => {
    await renderApp('/')
    const boards = [...document.querySelectorAll<HTMLElement>('.lp .bwrap')]
    expect(boards).toHaveLength(11)
    for (const board of boards) {
      expect(board.querySelectorAll('[data-piece="wk"]'), 'rei branco').toHaveLength(1)
      expect(board.querySelectorAll('[data-piece="bk"]'), 'rei preto').toHaveLength(1)
    }
  })

  it('PLY-02 na lição ao vivo um lance ilegal é recusado e a posição fica igual', async () => {
    const app = await renderApp('/')
    const lesson = section('licao')
    const before = boardOf(lesson)
    // cavalo de g1 para g3 não é lance de cavalo
    await app.user.click(squareIn(lesson, 'g1'))
    await app.user.click(squareIn(lesson, 'g3'))
    expect(boardOf(lesson)).toBe(before)
    expect(pieceIn(lesson, 'g1')).toBe('wn')
    expect(within(lesson).getByText('Passo 2 de 6')).toBeInTheDocument()
  })

  it('LES-04 na lição ao vivo um lance legal que não é o esperado devolve a peça e traz a dica do Pip', async () => {
    const app = await renderApp('/')
    const lesson = section('licao')
    await app.user.click(squareIn(lesson, 'g1'))
    await app.user.click(squareIn(lesson, 'h3'))
    expect(pieceIn(lesson, 'g1')).toBe('wn')
    expect(pieceIn(lesson, 'h3')).toBeNull()
    const hint = within(lesson).getByText('Quase lá, pense em dois passos para frente e um para o lado.')
    expect(hint.closest('.pipb')?.querySelector('[data-pip="pensando"]')).not.toBeNull()
    expect(within(lesson).getByText('Passo 2 de 6')).toBeInTheDocument()
  })

  it('LES-03 na lição ao vivo o lance esperado marca o passo e avança para o seguinte', async () => {
    const app = await renderApp('/')
    const lesson = section('licao')
    await app.user.click(squareIn(lesson, 'g1'))
    await app.user.click(squareIn(lesson, 'f3'))
    expect(pieceIn(lesson, 'f3')).toBe('wn')
    expect(pieceIn(lesson, 'g1')).toBeNull()
    expect(within(lesson).getByText('Passo 3 de 6')).toBeInTheDocument()
    expect(within(lesson).getByRole('progressbar', { name: 'Passos concluídos' })).toHaveAttribute(
      'aria-valuenow',
      '50',
    )
    const praise = within(lesson).getByText('Muito bem, o cavalo ataca o peão em e5!')
    expect(praise.closest('.pipb')?.querySelector('[data-pip="feliz"]')).not.toBeNull()

    // "Refazer" volta ao passo 2, com o cavalo em g1
    await app.user.click(within(lesson).getByRole('button', { name: 'Refazer' }))
    expect(pieceIn(lesson, 'g1')).toBe('wn')
    expect(within(lesson).getByText('Passo 2 de 6')).toBeInTheDocument()
  })

  it('UI-05 na lição ao vivo a pessoa joga digitando o lance e ele é anunciado em texto', async () => {
    const app = await renderApp('/')
    await app.user.click(screen.getByRole('tab', { name: 'Lição' }))
    const lesson = section('d-licao')
    const field = within(lesson).getByLabelText('Digite o lance')
    // lance que não existe na posição: nada muda
    await app.user.type(field, 'Cd4{Enter}')
    expect(pieceIn(lesson, 'g1')).toBe('wn')
    expect(within(lesson).getByText('Quase lá, pense em dois passos para frente e um para o lado.')).toBeInTheDocument()

    await app.user.clear(field)
    await app.user.type(field, 'Cf3{Enter}')
    expect(pieceIn(lesson, 'f3')).toBe('wn')
    expect(within(lesson).getByText('Passo 3 de 6')).toBeInTheDocument()
    expect(lesson.querySelector('[aria-live="polite"]')).toHaveTextContent('Cavalo de g1 para f3')
  })

  it('PUZ-03 no quebra-cabeça ao vivo o lance errado conta um erro e a peça volta', async () => {
    const app = await renderApp('/')
    const puzzle = await open(app, 'Quebra-cabeças', 'puzzle-s')
    expect(within(puzzle).getByText('Brancas jogam · Mate em 1')).toBeInTheDocument()
    await app.user.click(squareIn(puzzle, 'a1'))
    await app.user.click(squareIn(puzzle, 'a7'))
    expect(pieceIn(puzzle, 'a1')).toBe('wr')
    expect(pieceIn(puzzle, 'a7')).toBeNull()
    expect(within(puzzle).getByText('Erros: 1')).toBeInTheDocument()
    const miss = within(puzzle).getByText('Não foi dessa vez, tente de novo.')
    expect(miss.closest('.pipb')?.querySelector('[data-pip="errou"]')).not.toBeNull()
  })

  it('PUZ-06 no quebra-cabeça ao vivo o xeque-mate mostra o rating novo e o ganho', async () => {
    const app = await renderApp('/')
    const puzzle = await open(app, 'Quebra-cabeças', 'puzzle-s')
    const rating = () => puzzle.querySelector('.ah .pill')?.textContent
    expect(rating()).toBe('Rating 640')
    await app.user.click(squareIn(puzzle, 'a1'))
    await app.user.click(squareIn(puzzle, 'a8'))
    expect(pieceIn(puzzle, 'a8')).toBe('wr')
    expect(rating()).toBe('Rating 652 +12')
    expect(within(puzzle).getByText('Xeque-mate, resolvido sem ajuda!')).toBeInTheDocument()
    expect(puzzle.querySelector('[aria-live="polite"]')).toHaveTextContent('Torre de a1 para a8, xeque-mate')
  })

  it('OPN-02 no treino ao vivo a CPU troca para uma variação diferente da anterior', async () => {
    const app = await renderApp('/')
    const opening = await open(app, 'Aberturas', 'abertura')
    const name = () => opening.querySelector('.card.n b')?.textContent ?? ''
    expect(name()).toBe('CPU jogou Bc5 (Giuoco Piano)')
    expect(within(opening).getByText('1 de 3 variações')).toBeInTheDocument()

    const seen = new Set([name()])
    for (let round = 0; round < 12; round++) {
      const previous = name()
      await app.user.click(within(opening).getByRole('button', { name: 'Treinar outra variação' }))
      expect(name()).not.toBe(previous)
      seen.add(name())
    }
    expect([...seen].sort()).toEqual([
      'CPU jogou Bc5 (Giuoco Piano)',
      'CPU jogou Be7 (Húngara)',
      'CPU jogou Cf6 (Dois Cavalos)',
    ])
    expect(within(opening).getByText('3 de 3 variações')).toBeInTheDocument()
  })

  it('OPN-05 sair do livro avisa, mostra o lance do livro com o motivo e oferece Desfazer e Continuar mesmo assim', async () => {
    const app = await renderApp('/')
    const opening = await open(app, 'Aberturas', 'abertura')
    await app.user.click(within(opening).getByRole('button', { name: 'Sair do livro' }))
    const card = within(opening)
      .getByText('Esse lance sai do livro.', { selector: 'b' })
      .closest('.card') as HTMLElement
    expect(card).toHaveAttribute('role', 'status')
    expect(card).toHaveTextContent('No livro: 3.Bc4, que mira f7 e prepara o roque.')
    expect(within(card).getByRole('button', { name: 'Continuar mesmo assim' })).toBeInTheDocument()

    await app.user.click(within(card).getByRole('button', { name: 'Desfazer' }))
    expect(within(opening).queryByText('Esse lance sai do livro.', { selector: 'b' })).not.toBeInTheDocument()
    expect(within(opening).getByText('Seu lance, Bc4.')).toBeInTheDocument()
  })

  it('PLY-07 a dica da partida ao vivo aponta com a seta um lance legal da posição', async () => {
    const app = await renderApp('/')
    const game = await open(app, 'Contra o computador', 'partida')
    expect(game.querySelector('.board .arw')).toBeNull()
    await app.user.click(within(game).getByRole('button', { name: 'Dica' }))
    expect(game.querySelectorAll('.board .arw').length).toBeGreaterThan(0)
    expect(within(game).getByText('Dica: Te1 protege o peão e4.')).toBeInTheDocument()

    // depois de voltar um par de lances a dica é outra: o roque, que agora é o lance da linha
    await app.user.click(within(game).getByRole('button', { name: 'Voltar' }))
    await app.user.click(within(game).getByRole('button', { name: 'Dica' }))
    expect(within(game).getByText('Dica: Roque pequeno.')).toBeInTheDocument()
  })

  it('PLY-06 voltar desfaz o último par de lances', async () => {
    const app = await renderApp('/')
    const game = await open(app, 'Contra o computador', 'partida')
    // 5. O-O Be7: rei branco em g1 e bispo preto em e7
    expect(pieceIn(game, 'g1')).toBe('wk')
    expect(pieceIn(game, 'e7')).toBe('bb')
    await app.user.click(within(game).getByRole('button', { name: 'Voltar' }))
    expect(pieceIn(game, 'e1')).toBe('wk')
    expect(pieceIn(game, 'h1')).toBe('wr')
    expect(pieceIn(game, 'f8')).toBe('bb')
    expect(within(game).getByText('Lance desfeito. Sua vez.')).toBeInTheDocument()
    expect(game.querySelector('.mv .cur')).toHaveTextContent('Cf6')
  })

  it('PLY-05 desistir pede confirmação antes de encerrar a partida', async () => {
    const app = await renderApp('/')
    const game = await open(app, 'Contra o computador', 'partida')
    await app.user.click(within(game).getByRole('button', { name: 'Desistir' }))
    expect(within(game).getByText('Desistir desta partida?')).toBeInTheDocument()
    expect(within(game).queryByText('Partida encerrada: derrota por desistência.')).not.toBeInTheDocument()

    await app.user.click(within(game).getByRole('button', { name: 'Não' }))
    expect(within(game).queryByText('Desistir desta partida?')).not.toBeInTheDocument()
    expect(within(game).queryByText('Partida encerrada: derrota por desistência.')).not.toBeInTheDocument()

    await app.user.click(within(game).getByRole('button', { name: 'Desistir' }))
    await app.user.click(within(game).getByRole('button', { name: 'Sim' }))
    expect(within(game).getByText('Partida encerrada: derrota por desistência.')).toBeInTheDocument()
  })

  it('PLY-01 a partida ao vivo deixa escolher o nível da CPU de 1 a 8, com o nome de cada um', async () => {
    const app = await renderApp('/')
    const game = await open(app, 'Contra o computador', 'partida')
    const levels = within(game).getByRole('group', { name: 'Rating do computador' })
    expect(within(levels).getAllByRole('button')).toHaveLength(8)
    expect(within(levels).getByRole('button', { name: 'Rating ~1350' })).toHaveAttribute('aria-pressed', 'true')
    await app.user.click(within(levels).getByRole('button', { name: 'Rating 3000+' }))
    expect(within(levels).getByRole('button', { name: 'Rating 3000+' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(game).getByText('Computador 3000+')).toBeInTheDocument()
    expect(within(game).getByText('Computador com rating 3000+. Boa sorte!')).toBeInTheDocument()
  })

  it('MAS-09 na tela de instalar ao vivo, offline, o Pip diz que o que foi baixado continua funcionando', async () => {
    const app = await renderApp('/')
    const install = await open(app, 'Instalar', 'instalar')
    expect(within(install).getByText('Instale e eu fico na sua tela inicial, até sem internet.')).toBeInTheDocument()
    expect(within(install).queryByText('Offline. O que já foi baixado continua funcionando.')).not.toBeInTheDocument()

    await app.user.click(within(install).getByRole('switch', { name: /Simular offline/ }))
    expect(within(install).getByText('Sem internet, mas o que você baixou continua comigo.')).toBeInTheDocument()
    expect(within(install).getByText('Offline. O que já foi baixado continua funcionando.')).toBeInTheDocument()

    // os passos mudam com a plataforma
    await app.user.click(within(install).getByRole('button', { name: 'iPhone' }))
    expect(within(install).getByText(/Adicionar à Tela de Início/)).toBeInTheDocument()
  })
})

describe('apresentação: as aberturas', () => {
  it('AB-38 a página mostra a aula falada, as defesas de cada lado, o nome na partida e os totais do conteúdo', async () => {
    await renderApp('/')
    const area = section('aberturas')
    expect(area).toHaveTextContent('com aula falada')
    const { openings } = realContent()
    for (const opening of openings) {
      const nome = opening.name.replace(/^(Abertura|Defesa|Contra a) /, '')
      expect(area, opening.name).toHaveTextContent(nome)
    }
    expect(area).toHaveTextContent('o app diz qual abertura está na mesa')
    const variations = openings.reduce((sum, opening) => sum + opening.variations.length, 0)
    expect(screen.getByRole('tab', { name: /^Aberturas/ })).toHaveTextContent(`Aberturas${openings.length}`)
    expect(section('progresso')).toHaveTextContent(`4 / ${variations}`)
    expect(within(area).getByRole('link', { name: 'Ver as aberturas' })).toHaveAttribute('href', '/app/aberturas')
  })
})

describe('apresentação: sem marcas de serviço', () => {
  it('AB-42 a página não cita o motor nem o serviço de voz, e leva às licenças', async () => {
    await renderApp('/')
    expect(document.body.textContent).not.toMatch(/stockfish|elevenlabs|speechify|voz gerada|voz de ia/i)
    expect(within(screen.getByRole('contentinfo')).getByRole('link', { name: 'Licenças' })).toHaveAttribute(
      'href',
      '/licencas',
    )
  })
})

describe('apresentação: Pip e movimento', () => {
  it('MAS-10 todo desenho do Pip da apresentação é decorativo e a fala dele está em texto', async () => {
    await renderApp('/')
    const drawings = [...document.querySelectorAll('.lp svg.pip')]
    expect(drawings.length).toBeGreaterThan(20)
    for (const drawing of drawings) expect(drawing).toHaveAttribute('aria-hidden', 'true')
    expect(section('mascote')).toHaveTextContent('Não foi dessa vez, tente de novo.')
  })

  it('MAS-13 desligar "Mostrar o Pip" na apresentação esconde o desenho e mantém as frases em texto', async () => {
    const app = await renderApp('/')
    const toggle = within(section('mascote')).getByRole('switch', { name: /Mostrar o Pip/ })
    expect(toggle).toBeChecked()
    await app.user.click(toggle)
    expect(toggle).not.toBeChecked()
    expect(document.querySelectorAll('.lp svg.pip')).toHaveLength(0)
    expect(within(section('progresso')).getAllByText(/Hoje ainda não teve lance/).length).toBeGreaterThan(0)
    expect(localStorage.getItem('pawnly-pip')).toBe('0')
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
    const first = document.querySelector('#licao .head.rv') as HTMLElement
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

  it('CLB-11 a página mostra o lance do dia, os colegas e as licenças sem apontar para um repositório', async () => {
    await renderApp('/')
    expect(section('lance').querySelector('[role="grid"]')).not.toBeNull()
    expect(section('colegas').querySelectorAll('.celenco li')).toHaveLength(6)
    expect(within(section('codigo')).getByRole('link', { name: 'Ver todas as licenças' })).toHaveAttribute(
      'href',
      '/licencas',
    )
    expect(section('codigo').querySelector('a[href^="http"]')).toBeNull()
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
