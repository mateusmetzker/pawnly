import { render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { mockMatchMedia } from '../test/setup'
import { LinkProvider, type UiLinkProps } from './Link'
import { type ShellItem, ShellLayout, WIDE_QUERY } from './ShellLayout'

const ITEMS: ShellItem[] = [
  { to: '/app', label: 'Início', icon: 'home', tab: true },
  { to: '/app/trilha', label: 'Trilha', icon: 'trail', tab: true, match: ['/app/licao'] },
  {
    to: '/app/treinar',
    label: 'Treinar',
    icon: 'target',
    tab: true,
    side: false,
    match: ['/app/quebra-cabecas', '/app/aberturas', '/app/jogar'],
  },
  { to: '/app/quebra-cabecas', label: 'Quebra-cabeças', icon: 'puzzle' },
  { to: '/app/aberturas', label: 'Aberturas', icon: 'book' },
  { to: '/app/jogar', label: 'Jogar', icon: 'knight' },
  { to: '/app/progresso', label: 'Progresso', icon: 'chart', tab: true },
]

function RouterLink({ to, children, ...rest }: UiLinkProps) {
  return (
    <a href={`#${to}`} data-router="1" {...rest}>
      {children}
    </a>
  )
}

function names(nav: HTMLElement): string[] {
  return within(nav)
    .getAllByRole('link')
    .map((link) => link.textContent ?? '')
}

it('UI-01 no celular a casca mostra as abas no rodapé, só com os itens marcados como aba', () => {
  const { container } = render(
    <ShellLayout items={ITEMS} currentPath="/app">
      <p>conteúdo da tela</p>
    </ShellLayout>,
  )
  const tabs = screen.getByRole('navigation', { name: 'Navegação do app' })
  expect(tabs).toHaveClass('tabs')
  expect(names(tabs)).toEqual(['Início', 'Trilha', 'Treinar', 'Progresso'])
  expect(screen.getAllByRole('navigation')).toHaveLength(1)
  expect(container.querySelector('.side')).toBeNull()
  expect(within(screen.getByRole('main')).getByText('conteúdo da tela')).toBeInTheDocument()
  expect(within(tabs).getByRole('link', { name: 'Trilha' })).toHaveAttribute('href', '/app/trilha')
})

it('UI-01 a partir de 1024 px a casca troca as abas pela barra lateral de vidro, com a marca e todos os itens', () => {
  mockMatchMedia(WIDE_QUERY, true)
  const { container } = render(
    <ShellLayout items={ITEMS} currentPath="/app/aberturas/italiana" sideFooter={<p>12 dias seguidos</p>}>
      <p>conteúdo da tela</p>
    </ShellLayout>,
  )
  const side = screen.getByRole('complementary', { name: 'Barra lateral' })
  expect(side).toHaveClass('side', 'glass')
  const nav = within(side).getByRole('navigation', { name: 'Navegação principal' })
  expect(names(nav)).toEqual(['Início', 'Trilha', 'Quebra-cabeças', 'Aberturas', 'Jogar', 'Progresso'])
  expect(within(side).getByRole('link', { name: 'Pawnly, início' })).toHaveAttribute('href', '/app')
  expect(within(side).getByText('12 dias seguidos')).toBeInTheDocument()
  expect(container.querySelector('.tabs')).toBeNull()
  expect(within(nav).getByRole('link', { name: 'Aberturas' })).toHaveAttribute('aria-current', 'page')
  expect(
    within(nav)
      .getAllByRole('link')
      .filter((link) => link.hasAttribute('aria-current')),
  ).toHaveLength(1)
})

it.each([
  ['/app', 'Início'],
  ['/app/trilha', 'Trilha'],
  ['/app/licao/o-cavalo', 'Trilha'],
  ['/app/treinar', 'Treinar'],
  ['/app/quebra-cabecas', 'Treinar'],
  ['/app/aberturas/italiana', 'Treinar'],
  ['/app/progresso', 'Progresso'],
])('UI-01 no celular a rota %s marca a aba %s como a tela atual', (path, label) => {
  render(<ShellLayout items={ITEMS} currentPath={path} />)
  const current = screen.getAllByRole('link').filter((link) => link.getAttribute('aria-current') === 'page')
  expect(current.map((link) => link.textContent)).toEqual([label])
})

it('UI-01 rota que não é de nenhum item não marca aba: o início não vale por todas as telas', () => {
  render(<ShellLayout items={ITEMS} currentPath="/app/ajustes" />)
  expect(screen.getAllByRole('link').filter((link) => link.hasAttribute('aria-current'))).toEqual([])
})

it('UI-01 tela de foco não mostra as abas no celular, e a faixa de cima fica antes do conteúdo', () => {
  render(
    <ShellLayout items={ITEMS} currentPath="/app/licao/o-cavalo" immersive header={<p>Offline</p>}>
      <p>Passo 2 de 6</p>
    </ShellLayout>,
  )
  expect(screen.queryByRole('navigation')).toBeNull()
  const main = screen.getByRole('main')
  expect(main.firstElementChild).toHaveTextContent('Offline')
  expect(main.lastElementChild).toHaveTextContent('Passo 2 de 6')
})

it('UI-01 a casca navega pelo link que o app entregar (o do roteador), sem recarregar a página', () => {
  render(
    <LinkProvider component={RouterLink}>
      <ShellLayout items={ITEMS} currentPath="/app" />
    </LinkProvider>,
  )
  for (const link of screen.getAllByRole('link')) expect(link).toHaveAttribute('data-router', '1')
  expect(screen.getByRole('link', { name: 'Progresso' })).toHaveAttribute('href', '#/app/progresso')
})
