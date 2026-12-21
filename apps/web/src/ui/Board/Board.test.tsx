import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { Board, type BoardProps } from './index'

/** Lição do cavalo: brancas jogam; o cavalo de g1 pode ir a e2, f3 ou h3. */
const START = '4k3/8/8/4p3/8/8/8/4K1N1 w - - 0 1'
const AFTER_NF3 = '4k3/8/8/4p3/8/5N2/8/4K3 b - - 1 1'
const DESTS = { g1: ['e2', 'f3', 'h3'], e1: ['d1', 'd2', 'e2', 'f1', 'f2'] }

function cell(square: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(`[role="gridcell"][data-sq="${square}"]`)
  if (found === null) throw new Error(`casa ${square} não encontrada`)
  return found
}

/** O que o tabuleiro está desenhando: casa -> peça (`wn` é cavalo branco). */
function drawn(container: HTMLElement): Record<string, string> {
  const pieces: Record<string, string> = {}
  for (const node of container.querySelectorAll('svg.board [data-p]')) {
    pieces[node.getAttribute('data-p') ?? ''] = node.getAttribute('data-piece') ?? ''
  }
  return pieces
}

function liveRegion(container: HTMLElement): HTMLElement {
  const region = container.querySelector<HTMLElement>('[aria-live="polite"]')
  if (region === null) throw new Error('região aria-live não encontrada')
  return region
}

function press(key: string): void {
  if (document.activeElement === null) throw new Error('nada em foco')
  fireEvent.keyDown(document.activeElement, { key })
}

function setup(props: Partial<BoardProps> = {}) {
  const onMoveAttempt = vi.fn()
  const onIllegalAttempt = vi.fn()
  const view = render(
    <Board
      fen={START}
      movable
      dests={DESTS}
      onMoveAttempt={onMoveAttempt}
      onIllegalAttempt={onIllegalAttempt}
      {...props}
    />,
  )
  return { ...view, onMoveAttempt, onIllegalAttempt }
}

/** Dá ao tabuleiro um tamanho de 400 px (casas de 50 px), já que o jsdom não faz layout. */
function layout(container: HTMLElement): HTMLElement {
  const grid = container.querySelector<HTMLElement>('[role="grid"]')
  if (grid === null) throw new Error('grade não encontrada')
  vi.spyOn(grid, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: 400,
    bottom: 400,
    width: 400,
    height: 400,
    toJSON: () => ({}),
  })
  return grid
}

function drag(grid: HTMLElement, from: string, path: ReadonlyArray<readonly [number, number]>): void {
  const [first, ...rest] = path
  if (first === undefined) return
  const pointer = { pointerId: 7, pointerType: 'mouse', isPrimary: true, button: 0 }
  fireEvent.pointerDown(cell(from), { ...pointer, clientX: first[0], clientY: first[1] })
  for (const [x, y] of rest) fireEvent.pointerMove(grid, { ...pointer, clientX: x, clientY: y })
  const end = path[path.length - 1] ?? first
  fireEvent.pointerUp(grid, { ...pointer, clientX: end[0], clientY: end[1] })
}

it('UI-05 cada casa do tabuleiro tem nome acessível com a casa e a peça', () => {
  render(<Board fen="4k3/8/8/8/4P3/8/8/R3K2q w - - 0 1" label="Posição da lição" />)
  expect(screen.getByRole('grid', { name: 'Posição da lição' })).toBeInTheDocument()
  expect(screen.getAllByRole('gridcell')).toHaveLength(64)
  expect(screen.getByRole('gridcell', { name: 'e4, peão branco' })).toBe(cell('e4'))
  expect(screen.getByRole('gridcell', { name: 'e8, rei preto' })).toBe(cell('e8'))
  expect(screen.getByRole('gridcell', { name: 'a1, torre branca' })).toBe(cell('a1'))
  expect(screen.getByRole('gridcell', { name: 'h1, dama preta' })).toBe(cell('h1'))
  expect(screen.getByRole('gridcell', { name: 'd5, vazia' })).toBe(cell('d5'))
})

it('UI-05 as setas levam o foco de casa em casa, pelas 64 casas', () => {
  setup()
  // A grade tem uma só parada de Tab: a casa do canto de baixo, à esquerda.
  const stops = screen.getAllByRole('gridcell').filter((node) => node.tabIndex === 0)
  expect(stops).toEqual([cell('a1')])

  cell('a1').focus()
  const visited = new Set<string>(['a1'])
  for (let rank = 1; rank <= 8; rank++) {
    const forward = rank % 2 === 1
    for (let step = 0; step < 7; step++) {
      press(forward ? 'ArrowRight' : 'ArrowLeft')
      visited.add(document.activeElement?.getAttribute('data-sq') ?? '')
    }
    expect(document.activeElement).toBe(cell(`${forward ? 'h' : 'a'}${rank}`))
    if (rank < 8) {
      press('ArrowUp')
      visited.add(document.activeElement?.getAttribute('data-sq') ?? '')
    }
  }
  expect(visited.size).toBe(64)

  // Na borda o foco fica onde está; para baixo ele volta.
  press('ArrowUp')
  expect(document.activeElement).toBe(cell('a8'))
  press('ArrowLeft')
  expect(document.activeElement).toBe(cell('a8'))
  press('ArrowDown')
  expect(document.activeElement).toBe(cell('a7'))
})

it('UI-05 mover a peça só com o teclado emite a tentativa de lance', () => {
  const { onMoveAttempt } = setup()
  cell('a1').focus()
  for (let step = 0; step < 6; step++) press('ArrowRight')
  expect(document.activeElement).toBe(cell('g1'))

  press('Enter')
  expect(cell('g1')).toHaveAttribute('aria-selected', 'true')
  expect(onMoveAttempt).not.toHaveBeenCalled()

  press('ArrowUp')
  press('ArrowUp')
  press('ArrowLeft')
  expect(document.activeElement).toBe(cell('f3'))
  // Com a peça escolhida, o nome da casa diz que ela é um destino.
  expect(cell('f3')).toHaveAccessibleName('f3, vazia, lance possível')

  press(' ')
  expect(onMoveAttempt).toHaveBeenCalledTimes(1)
  expect(onMoveAttempt).toHaveBeenCalledWith({ from: 'g1', to: 'f3' })
})

it('UI-05 Esc cancela a peça escolhida no teclado e nenhuma tentativa sai', () => {
  const { onMoveAttempt, onIllegalAttempt } = setup()
  cell('g1').focus()
  press('Enter')
  expect(cell('g1')).toHaveAttribute('aria-selected', 'true')

  press('Escape')
  expect(cell('g1')).toHaveAttribute('aria-selected', 'false')
  press('ArrowUp')
  press('ArrowUp')
  press('ArrowLeft')
  press('Enter')
  expect(onMoveAttempt).not.toHaveBeenCalled()
  expect(onIllegalAttempt).not.toHaveBeenCalled()
})

it('UI-05 com as pretas embaixo, as setas seguem o que está desenhado', () => {
  setup({ orientation: 'black' })
  const rows = screen.getAllByRole('row')
  // A primeira linha da tela é a fila 1, de h até a.
  expect([...(rows[0]?.children ?? [])].map((node) => node.getAttribute('data-sq'))).toEqual([
    'h1',
    'g1',
    'f1',
    'e1',
    'd1',
    'c1',
    'b1',
    'a1',
  ])
  const stops = screen.getAllByRole('gridcell').filter((node) => node.tabIndex === 0)
  expect(stops).toEqual([cell('h8')])
  cell('h8').focus()
  press('ArrowRight')
  expect(document.activeElement).toBe(cell('g8'))
  press('ArrowUp')
  expect(document.activeElement).toBe(cell('g7'))
})

it('UI-05 o anúncio do lance vai para a região aria-live polite do tabuleiro', () => {
  const { container, rerender } = render(<Board fen={START} movable dests={DESTS} />)
  const region = liveRegion(container)
  expect(region.textContent).toBe('')

  rerender(<Board fen={AFTER_NF3} lastMove="g1f3" announcement="Cavalo de g1 para f3" />)
  expect(liveRegion(container)).toBe(region)
  expect(region).toHaveAttribute('aria-live', 'polite')
  expect(region).toHaveTextContent('Cavalo de g1 para f3')

  rerender(<Board fen={AFTER_NF3} lastMove="g1f3" announcement="Peão de e5 para e4" />)
  expect(region).toHaveTextContent('Peão de e5 para e4')
})

it('PLY-02 tocar a origem e o destino emite a tentativa, e o desenho só muda quando chega um fen novo', () => {
  const { container, rerender, onMoveAttempt } = setup()
  const before = drawn(container)
  expect(before).toEqual({ e8: 'bk', e5: 'bp', e1: 'wk', g1: 'wn' })

  fireEvent.click(cell('g1'))
  fireEvent.click(cell('f3'))
  expect(onMoveAttempt).toHaveBeenCalledWith({ from: 'g1', to: 'f3' })
  // O tabuleiro só avisou: a posição desenhada é a mesma.
  expect(drawn(container)).toEqual(before)
  expect(cell('g1')).toHaveAccessibleName('g1, cavalo branco')

  rerender(<Board fen={AFTER_NF3} movable={false} lastMove="g1f3" />)
  expect(drawn(container)).toEqual({ e8: 'bk', e5: 'bp', e1: 'wk', f3: 'wn' })
  expect(cell('f3')).toHaveAccessibleName('f3, cavalo branco')
  expect(cell('g1')).toHaveAccessibleName('g1, vazia')
})

it('PLY-02 destino fora de dests não emite tentativa e a peça fica onde estava', () => {
  const { container, onMoveAttempt } = setup()
  const before = drawn(container)

  fireEvent.click(cell('g1'))
  fireEvent.click(cell('g3'))
  expect(onMoveAttempt).not.toHaveBeenCalled()
  expect(drawn(container)).toEqual(before)
  expect(cell('g1')).toHaveAttribute('aria-selected', 'false')
  expect(liveRegion(container)).toHaveTextContent('Esse lance não é permitido. A peça voltou para g1.')

  // Pelo teclado é igual: o rei não chega a e3.
  cell('e1').focus()
  press('Enter')
  press('ArrowUp')
  press('ArrowUp')
  press('Enter')
  expect(onMoveAttempt).not.toHaveBeenCalled()
  expect(drawn(container)).toEqual(before)
})

it('PLY-02 peça sem lance em dests pode ser tocada, mas nenhum destino dela vira tentativa', () => {
  const { container, onMoveAttempt, onIllegalAttempt } = setup({ dests: { g1: ['f3'] } })
  fireEvent.click(cell('e1'))
  expect(cell('e1')).toHaveAttribute('aria-selected', 'true')
  fireEvent.click(cell('e2'))
  expect(onMoveAttempt).not.toHaveBeenCalled()
  expect(onIllegalAttempt).toHaveBeenCalledWith({ from: 'e1', to: 'e2' })
  expect(drawn(container)).toEqual({ e8: 'bk', e5: 'bp', e1: 'wk', g1: 'wn' })
})

it('PLY-02 sem dests nenhum gesto vira tentativa', () => {
  const { onMoveAttempt } = setup({ dests: undefined })
  fireEvent.click(cell('g1'))
  fireEvent.click(cell('f3'))
  cell('g1').focus()
  press('Enter')
  press('ArrowUp')
  press('Enter')
  expect(onMoveAttempt).not.toHaveBeenCalled()
})

it('PLY-02 com movable desligado nenhum gesto vira tentativa nem escolhe peça', () => {
  const { container, onMoveAttempt, onIllegalAttempt } = setup({ movable: false })
  fireEvent.click(cell('g1'))
  fireEvent.click(cell('f3'))
  cell('g1').focus()
  press('Enter')
  drag(layout(container), 'g1', [
    [325, 375],
    [300, 320],
    [275, 275],
  ])
  expect(onMoveAttempt).not.toHaveBeenCalled()
  expect(onIllegalAttempt).not.toHaveBeenCalled()
  expect(container.querySelector('[aria-selected="true"]')).toBeNull()
})

it('PLY-02 a peça do adversário não pode ser escolhida', () => {
  const { container, onMoveAttempt } = setup({ dests: { ...DESTS, e5: ['e4'] } })
  fireEvent.click(cell('e5'))
  fireEvent.click(cell('e4'))
  expect(onMoveAttempt).not.toHaveBeenCalled()
  expect(container.querySelector('[aria-selected="true"]')).toBeNull()
})

it('PLY-02 tocar em outra peça própria troca a escolha, sem emitir tentativa', () => {
  const { onMoveAttempt, onIllegalAttempt } = setup()
  fireEvent.click(cell('g1'))
  fireEvent.click(cell('e1'))
  expect(cell('e1')).toHaveAttribute('aria-selected', 'true')
  expect(cell('g1')).toHaveAttribute('aria-selected', 'false')
  expect(onMoveAttempt).not.toHaveBeenCalled()
  expect(onIllegalAttempt).not.toHaveBeenCalled()
  fireEvent.click(cell('e2'))
  expect(onMoveAttempt).toHaveBeenCalledWith({ from: 'e1', to: 'e2' })
})

it('PLY-02 arrastar a peça até uma casa de dests emite a tentativa; soltar fora de dests, não', () => {
  const { container, onMoveAttempt, onIllegalAttempt } = setup()
  const grid = layout(container)
  const before = drawn(container)

  // g1 -> g3 não está em dests: a peça volta.
  drag(grid, 'g1', [
    [325, 375],
    [325, 320],
    [325, 275],
  ])
  expect(onMoveAttempt).not.toHaveBeenCalled()
  expect(onIllegalAttempt).toHaveBeenCalledWith({ from: 'g1', to: 'g3' })
  expect(drawn(container)).toEqual(before)
  expect(container.querySelector<SVGElement>('[data-p="g1"]')?.style.transform).toBe('')

  // Soltar fora do tabuleiro só devolve a peça.
  drag(grid, 'g1', [
    [325, 375],
    [325, 420],
    [325, 460],
  ])
  expect(onMoveAttempt).not.toHaveBeenCalled()
  expect(onIllegalAttempt).toHaveBeenCalledTimes(1)

  // g1 -> f3 está em dests.
  drag(grid, 'g1', [
    [325, 375],
    [300, 320],
    [275, 275],
  ])
  expect(onMoveAttempt).toHaveBeenCalledTimes(1)
  expect(onMoveAttempt).toHaveBeenCalledWith({ from: 'g1', to: 'f3' })
  expect(drawn(container)).toEqual(before)
})

it('PLY-02 a peça acompanha o dedo enquanto é arrastada e volta ao lugar ao soltar', () => {
  const { container } = setup()
  const grid = layout(container)
  const pointer = { pointerId: 3, pointerType: 'mouse', isPrimary: true, button: 0 }
  fireEvent.pointerDown(cell('g1'), { ...pointer, clientX: 325, clientY: 375 })
  fireEvent.pointerMove(grid, { ...pointer, clientX: 275, clientY: 275 })
  const knight = container.querySelector<SVGElement>('[data-p="g1"]')
  // 400 px de tabuleiro para 80 unidades: 50 px à esquerda e 100 px acima são 10 e 20 unidades.
  expect(knight?.style.transform).toBe('translate(-10.00px, -20.00px)')
  expect(knight).toHaveClass('drag')
  fireEvent.pointerCancel(grid, pointer)
  expect(knight?.style.transform).toBe('')
  expect(container.querySelector('[aria-selected="true"]')).toBeNull()
})

it('PLY-02 peão que chega à última fila pede a peça da promoção antes de emitir a tentativa', () => {
  const { onMoveAttempt } = setup({ fen: '4k3/6P1/8/8/8/8/8/4K3 w - - 0 1', dests: { g7: ['g8'] } })
  fireEvent.click(cell('g7'))
  fireEvent.click(cell('g8'))
  expect(onMoveAttempt).not.toHaveBeenCalled()

  const dialog = screen.getByRole('dialog', { name: 'Promover o peão a' })
  expect(dialog).toBeInTheDocument()
  for (const name of ['Dama', 'Torre', 'Bispo', 'Cavalo']) {
    expect(screen.getByRole('button', { name })).toBeInTheDocument()
  }
  // A primeira opção recebe o foco, para o teclado seguir daí.
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Dama' }))

  fireEvent.click(screen.getByRole('button', { name: 'Cavalo' }))
  expect(onMoveAttempt).toHaveBeenCalledTimes(1)
  expect(onMoveAttempt).toHaveBeenCalledWith({ from: 'g7', to: 'g8', promotion: 'n' })
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('PLY-02 cancelar a escolha da promoção não emite tentativa', () => {
  const { onMoveAttempt } = setup({ fen: '4k3/8/8/8/8/8/1p6/4K3 b - - 0 1', dests: { b2: ['b1'] } })
  cell('b2').focus()
  press('Enter')
  press('ArrowDown')
  press('Enter')
  expect(screen.getByRole('dialog')).toBeInTheDocument()

  press('Escape')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(onMoveAttempt).not.toHaveBeenCalled()
  // O foco volta para a casa do peão.
  expect(document.activeElement).toBe(cell('b2'))

  fireEvent.click(cell('b2'))
  fireEvent.click(cell('b1'))
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
  expect(onMoveAttempt).not.toHaveBeenCalled()
})

it('PLY-02 um fen que não é FEN não derruba a tela: o tabuleiro desenha o que consegue ler', () => {
  const { container } = render(<Board fen="isso não é um fen" />)
  expect(screen.getAllByRole('gridcell')).toHaveLength(64)
  expect(drawn(container)).toEqual({})
})

it('LES-04 lance recusado avisa quem chama, para a dica aparecer, e a peça volta para a casa', () => {
  const { container, onMoveAttempt, onIllegalAttempt } = setup()
  fireEvent.click(cell('g1'))
  fireEvent.click(cell('h5'))
  expect(onIllegalAttempt).toHaveBeenCalledTimes(1)
  expect(onIllegalAttempt).toHaveBeenCalledWith({ from: 'g1', to: 'h5' })
  expect(onMoveAttempt).not.toHaveBeenCalled()
  expect(drawn(container).g1).toBe('wn')
})

it('LES-04 a dica marca a casa, a origem e a seta no desenho, sem mexer nas peças', () => {
  const { container, rerender } = setup()
  const before = drawn(container)
  expect(container.querySelector('.tgt')).toBeNull()

  rerender(<Board fen={START} movable dests={DESTS} target="f3" highlights={['g1']} arrow="g1f3" />)
  // f3 fica na coluna 5 e na linha 5 da tela: centro em (55, 55) do desenho de 80 unidades.
  const dot = container.querySelector('circle.tgt')
  expect(dot).toHaveAttribute('cx', '55')
  expect(dot).toHaveAttribute('cy', '55')
  expect(container.querySelector('rect.hl')).toHaveAttribute('data-hl', 'g1')
  expect(container.querySelectorAll('.arw')).toHaveLength(2)
  expect(drawn(container)).toEqual(before)
})

it('UI-07 a peça do último lance desliza só por classe de CSS, da casa de origem até o destino', () => {
  const { container } = render(<Board fen={AFTER_NF3} lastMove={{ from: 'g1', to: 'f3' }} />)
  const knight = container.querySelector<SVGElement>('[data-p="f3"]')
  // O deslize é a classe .slide, cujo CSS só existe em prefers-reduced-motion: no-preference.
  expect(knight).toHaveClass('slide')
  expect(knight?.style.getPropertyValue('--dx')).toBe('10px')
  expect(knight?.style.getPropertyValue('--dy')).toBe('20px')
  expect(knight?.style.transform).toBe('')
  expect(knight?.style.animation ?? '').toBe('')
  for (const other of container.querySelectorAll('[data-p]:not([data-p="f3"])')) {
    expect(other).not.toHaveClass('slide')
  }
  // As duas casas do lance ficam pintadas.
  expect([...container.querySelectorAll('rect.hl')].map((node) => node.getAttribute('data-hl')).sort()).toEqual([
    'f3',
    'g1',
  ])
})
