import { act, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { startPwa } from '../../lib/pwa'
import { renderApp } from '../../test/harness'
import { mockMatchMedia } from '../../test/setup'
import { WIDE_QUERY } from '../../ui'

const UA = {
  android:
    'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  windows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
}

const STEPS = {
  android: ['Toque no menu ⋮ do Chrome.', 'Escolha Instalar app.', 'Abra o Pawnly pela tela inicial.'],
  ios: ['Toque em Compartilhar no Safari.', 'Escolha Adicionar à Tela de Início.', 'Abra o Pawnly pela tela inicial.'],
  desktop: [
    'Clique no ícone de instalar na barra de endereço.',
    'Confirme em Instalar.',
    'Abra o Pawnly pelo menu de aplicativos.',
  ],
}

const SENTENCE = {
  home: 'Instale e eu fico na sua tela inicial, até sem internet.',
  desktop: 'Instale e eu fico no seu menu de aplicativos, até sem internet.',
  offline: 'Sem internet, mas o que você baixou continua funcionando comigo.',
}

function openOn(userAgent: string) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent)
  return renderApp('/app/instalar')
}

/** Os passos que a tela mostra, na ordem, sem o número. */
function shownSteps(): string[] {
  const list = screen.getByRole('list', { name: 'Passo a passo' })
  return within(list)
    .getAllByRole('listitem')
    .map((item) => item.querySelector('span')?.textContent ?? '')
}

function setNetwork(online: boolean): void {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online)
  act(() => {
    window.dispatchEvent(new Event(online ? 'online' : 'offline'))
  })
}

/** O navegador avisa que aceita instalar o app, como o Chrome faz com o `beforeinstallprompt`. */
function browserOffersInstall() {
  const prompt = vi.fn(async () => {})
  act(() => {
    window.dispatchEvent(Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt }))
  })
  return prompt
}

const installButton = () => screen.queryByRole('button', { name: 'Instalar' })

beforeAll(() => {
  // No app, o boot (`main.tsx`) chama `startPwa()` antes de o React montar.
  startPwa()
})

afterEach(() => {
  // Tira o pedido de instalação guardado: um teste não deixa o botão "Instalar" para o próximo.
  act(() => {
    window.dispatchEvent(new Event('appinstalled'))
  })
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('instalar app: passos por plataforma', () => {
  it('PWA-02 "Instalar app" está nos ajustes e abre a tela de instalar', async () => {
    const app = await renderApp('/app/ajustes')
    await app.user.click(await screen.findByRole('link', { name: 'Instalar app' }))
    expect(app.path()).toBe('/app/instalar')
    expect(await screen.findByRole('heading', { level: 1, name: 'Instalar o Pawnly' })).toBeInTheDocument()
  })

  it('PWA-02 no Android a tela mostra os passos do Android', async () => {
    await openOn(UA.android)
    expect(await screen.findByRole('button', { name: 'Android' })).toHaveAttribute('aria-pressed', 'true')
    expect(shownSteps()).toEqual(STEPS.android)
  })

  it('PWA-02 no iPhone a tela mostra os passos do iOS', async () => {
    await openOn(UA.iphone)
    expect(await screen.findByRole('button', { name: 'iPhone' })).toHaveAttribute('aria-pressed', 'true')
    expect(shownSteps()).toEqual(STEPS.ios)
  })

  it('PWA-02 no computador a tela mostra os passos do computador', async () => {
    await openOn(UA.windows)
    expect(await screen.findByRole('button', { name: 'Computador' })).toHaveAttribute('aria-pressed', 'true')
    expect(shownSteps()).toEqual(STEPS.desktop)
  })

  it('PWA-02 na janela do desktop o cabeçalho diz a plataforma e os passos são os dela', async () => {
    mockMatchMedia(WIDE_QUERY, true)
    await openOn(UA.windows)
    const title = await screen.findByRole('heading', { level: 1, name: 'Instalar o Pawnly' })
    expect(within(title.parentElement as HTMLElement).getByText('Computador')).toBeInTheDocument()
    expect(shownSteps()).toEqual(STEPS.desktop)
  })

  it('PWA-02 o nome do botão a procurar no navegador vem em destaque no passo', async () => {
    await openOn(UA.android)
    const list = await screen.findByRole('list', { name: 'Passo a passo' })
    expect(within(list).getByText('Instalar app').tagName).toBe('B')
  })

  it('PWA-02 a pessoa escolhe outra plataforma e vê os passos dela', async () => {
    const app = await openOn(UA.android)
    await app.user.click(await screen.findByRole('button', { name: 'iPhone' }))
    expect(screen.getByRole('button', { name: 'iPhone' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Android' })).toHaveAttribute('aria-pressed', 'false')
    expect(shownSteps()).toEqual(STEPS.ios)

    await app.user.click(screen.getByRole('button', { name: 'Computador' }))
    expect(shownSteps()).toEqual(STEPS.desktop)
  })
})

describe('instalar app: o botão "Instalar"', () => {
  it('PWA-02 sem o navegador permitir, a tela não tem botão "Instalar", só os passos', async () => {
    await openOn(UA.iphone)
    await screen.findByRole('list', { name: 'Passo a passo' })
    expect(installButton()).toBeNull()
  })

  it('PWA-02 quando o navegador permite, "Instalar" abre o pedido de instalação e a tela confirma', async () => {
    const app = await openOn(UA.android)
    await screen.findByRole('list', { name: 'Passo a passo' })
    expect(installButton()).toBeNull()

    const prompt = browserOffersInstall()
    expect(prompt).not.toHaveBeenCalled()
    await app.user.click(screen.getByRole('button', { name: 'Instalar' }))

    expect(prompt).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Pedido de instalação enviado ao navegador.').closest('[role="status"]')).not.toBeNull()
    // cada pedido do navegador serve uma vez
    expect(installButton()).toBeNull()
  })

  it('PWA-02 o pedido que o navegador fez antes de a tela abrir vale quando a pessoa chega nela', async () => {
    const prompt = browserOffersInstall()
    const app = await renderApp('/app')
    await app.user.click(await screen.findByRole('link', { name: 'Ajustes' }))
    await app.user.click(await screen.findByRole('link', { name: 'Instalar app' }))

    await app.user.click(await screen.findByRole('button', { name: 'Instalar' }))
    expect(prompt).toHaveBeenCalledTimes(1)
  })

  it('PWA-02 na janela do desktop "Instalar" vem com "Agora não", que volta ao início', async () => {
    mockMatchMedia(WIDE_QUERY, true)
    const app = await openOn(UA.windows)
    await screen.findByRole('list', { name: 'Passo a passo' })
    expect(screen.queryByRole('link', { name: 'Agora não' })).toBeNull()

    const prompt = browserOffersInstall()
    expect(screen.getByRole('button', { name: 'Instalar' })).toBeEnabled()
    await app.user.click(screen.getByRole('link', { name: 'Agora não' }))
    expect(app.path()).toBe('/app')
    expect(prompt).not.toHaveBeenCalled()
  })

  it('PWA-02 depois de o app ser instalado, o botão "Instalar" sai da tela', async () => {
    await openOn(UA.android)
    browserOffersInstall()
    expect(await screen.findByRole('button', { name: 'Instalar' })).toBeInTheDocument()

    act(() => {
      window.dispatchEvent(new Event('appinstalled'))
    })
    expect(installButton()).toBeNull()
  })
})

describe('instalar app: o Pip', () => {
  it('MAS-09 a tela de instalar mostra o Pip com uma frase', async () => {
    await openOn(UA.android)
    const balloon = (await screen.findByText(SENTENCE.home)).closest('[role="status"]') as HTMLElement
    expect(balloon).not.toBeNull()
    expect(balloon.querySelector('[data-pip="feliz"] svg')).toHaveAttribute('aria-hidden', 'true')
    // uma frase só
    expect(document.querySelectorAll('.pipb')).toHaveLength(1)
    expect(SENTENCE.home.length).toBeLessThanOrEqual(100)
  })

  it('MAS-09 no computador a frase fala do menu de aplicativos', async () => {
    mockMatchMedia(WIDE_QUERY, true)
    await openOn(UA.windows)
    expect((await screen.findByText(SENTENCE.desktop)).closest('[role="status"]')).not.toBeNull()
    expect(document.querySelectorAll('.pipb')).toHaveLength(1)
  })

  it('MAS-09 sem rede, a frase do Pip diz que o que foi baixado continua funcionando', async () => {
    await openOn(UA.android)
    await screen.findByText(SENTENCE.home)

    setNetwork(false)
    const balloon = screen.getByText(SENTENCE.offline).closest('[role="status"]') as HTMLElement
    expect(SENTENCE.offline).toMatch(/o que você baixou continua funcionando/)
    expect(balloon.querySelector('[data-pip] svg')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.queryByText(SENTENCE.home)).toBeNull()
    expect(document.querySelectorAll('.pipb')).toHaveLength(1)

    setNetwork(true)
    expect(screen.getByText(SENTENCE.home)).toBeInTheDocument()
    expect(screen.queryByText(SENTENCE.offline)).toBeNull()
  })

  it('MAS-09 a tela já aberta sem rede nasce com a frase de offline', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    await openOn(UA.iphone)
    expect((await screen.findByText(SENTENCE.offline)).closest('[role="status"]')).not.toBeNull()
  })
})

describe('instalar app: sem rede', () => {
  it('PWA-04 sem rede aparece o aviso "Offline" e a tela de instalar segue funcionando', async () => {
    const app = await openOn(UA.android)
    await screen.findByRole('list', { name: 'Passo a passo' })
    browserOffersInstall()
    expect(screen.queryByText('Offline. O que já foi baixado continua funcionando.')).toBeNull()

    setNetwork(false)
    expect(
      screen.getByText('Offline. O que já foi baixado continua funcionando.').closest('[role="status"]'),
    ).not.toBeNull()

    // nada aqui precisa de rede: os passos trocam e o botão continua ligado
    await app.user.click(screen.getByRole('button', { name: 'Computador' }))
    expect(shownSteps()).toEqual(STEPS.desktop)
    expect(screen.getByRole('button', { name: 'Instalar' })).toBeEnabled()

    setNetwork(true)
    expect(screen.queryByText('Offline. O que já foi baixado continua funcionando.')).toBeNull()
  })
})
