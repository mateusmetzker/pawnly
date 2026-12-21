import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { NeedsNetwork } from './NeedsNetwork'
import { OfflineNotice } from './OfflineNotice'
import { useOnline } from './useOnline'

function setNetwork(online: boolean): void {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online)
  act(() => {
    window.dispatchEvent(new Event(online ? 'online' : 'offline'))
  })
}

function Probe() {
  return <output>{useOnline() ? 'com rede' : 'sem rede'}</output>
}

afterEach(() => {
  vi.restoreAllMocks()
})

it('PWA-04 useOnline segue navigator.onLine e os eventos online e offline', () => {
  render(<Probe />)
  expect(screen.getByRole('status')).toHaveTextContent('com rede')
  setNetwork(false)
  expect(screen.getByRole('status')).toHaveTextContent('sem rede')
  setNetwork(true)
  expect(screen.getByRole('status')).toHaveTextContent('com rede')
})

it('PWA-04 sem rede aparece o aviso "Offline"; com rede, nada', () => {
  const { container } = render(<OfflineNotice />)
  expect(container).toBeEmptyDOMElement()

  setNetwork(false)
  expect(screen.getByRole('status')).toHaveTextContent('Offline. O que já foi baixado continua funcionando.')

  setNetwork(true)
  expect(container).toBeEmptyDOMElement()
})

it('PWA-04 sem rede o que precisa de rede fica desligado e a tela explica o motivo', () => {
  const onClick = vi.fn()
  render(
    <NeedsNetwork>
      <button type="button" onClick={onClick}>
        Baixar mais quebra-cabeças
      </button>
    </NeedsNetwork>,
  )
  const button = screen.getByRole('button', { name: 'Baixar mais quebra-cabeças' })
  expect(button).toBeEnabled()
  expect(screen.queryByText(/Precisa de internet/)).toBeNull()

  setNetwork(false)
  expect(button).toBeDisabled()
  expect(screen.getByText('Precisa de internet. Volta a funcionar quando a conexão voltar.')).toBeInTheDocument()
  fireEvent.click(button)
  expect(onClick).not.toHaveBeenCalled()

  setNetwork(true)
  expect(button).toBeEnabled()
  expect(screen.queryByText(/Precisa de internet/)).toBeNull()
  fireEvent.click(button)
  expect(onClick).toHaveBeenCalledTimes(1)
})

it('PWA-04 sem rede só o que está dentro de NeedsNetwork desliga; o resto da tela segue funcionando', () => {
  const play = vi.fn()
  const follow = vi.fn((event: { preventDefault: () => void }) => event.preventDefault())
  render(
    <>
      <button type="button" onClick={play}>
        Jogar contra o computador
      </button>
      <NeedsNetwork online={false} reason="Entrar na conta precisa de internet.">
        <a href="/app/entrar" onClick={follow}>
          Entrar
        </a>
        <input aria-label="E-mail" />
      </NeedsNetwork>
    </>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Jogar contra o computador' }))
  expect(play).toHaveBeenCalledTimes(1)

  // O link perde o clique e o campo fica desligado; a frase é a que a tela passou.
  fireEvent.click(screen.getByRole('link', { name: 'Entrar' }))
  expect(follow).not.toHaveBeenCalled()
  expect(screen.getByRole('textbox', { name: 'E-mail' })).toBeDisabled()
  expect(screen.getByText('Entrar na conta precisa de internet.')).toBeInTheDocument()
})
