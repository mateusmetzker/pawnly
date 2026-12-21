import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { LoadState } from './LoadState'

it('UI-08 enquanto a tela carrega mostra o estado de carga, sem o conteúdo', () => {
  render(
    <LoadState state="loading">
      <p>Sua trilha</p>
    </LoadState>,
  )
  expect(screen.getByRole('status')).toHaveTextContent('Carregando…')
  expect(screen.queryByText('Sua trilha')).toBeNull()
  expect(screen.queryByRole('button')).toBeNull()
})

it('UI-08 quando a carga falha mostra o erro com "Tentar de novo" e o botão chama onRetry', () => {
  const onRetry = vi.fn()
  render(
    <LoadState state="error" onRetry={onRetry}>
      <p>Sua trilha</p>
    </LoadState>,
  )
  expect(screen.getByRole('status')).toHaveTextContent('Não deu para carregar agora.')
  expect(screen.queryByText('Sua trilha')).toBeNull()
  expect(screen.queryByText('Carregando…')).toBeNull()

  const retry = screen.getByRole('button', { name: 'Tentar de novo' })
  expect(onRetry).not.toHaveBeenCalled()
  fireEvent.click(retry)
  expect(onRetry).toHaveBeenCalledTimes(1)
  fireEvent.click(retry)
  expect(onRetry).toHaveBeenCalledTimes(2)
})

it('UI-08 a tela pode dar a própria frase de erro, e o botão continua sendo "Tentar de novo"', () => {
  render(<LoadState state="error" errorText="Muitos pedidos agora, espere um pouco." onRetry={() => {}} />)
  expect(screen.getByRole('status')).toHaveTextContent('Muitos pedidos agora, espere um pouco.')
  expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
})

it('UI-08 com a carga pronta mostra só o conteúdo', () => {
  render(
    <LoadState state="ready" onRetry={() => {}}>
      <p>Sua trilha</p>
    </LoadState>,
  )
  expect(screen.getByText('Sua trilha')).toBeInTheDocument()
  expect(screen.queryByRole('status')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull()
})

it('UI-08 da carga para o erro e do erro para o pronto, a tela troca de estado', () => {
  const { rerender } = render(<LoadState state="loading">conteúdo</LoadState>)
  expect(screen.getByText('Carregando…')).toBeInTheDocument()
  rerender(<LoadState state="error">conteúdo</LoadState>)
  expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
  rerender(<LoadState state="ready">conteúdo</LoadState>)
  expect(screen.getByText('conteúdo')).toBeInTheDocument()
  expect(screen.queryByRole('button')).toBeNull()
})
