import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import {
  ActionRow,
  Button,
  Card,
  CtaButton,
  ICON_NAMES,
  Icon,
  IconButton,
  IconSquare,
  isIconName,
  ListRow,
  MoveInput,
  PageHeader,
  Pill,
  ProgressBar,
  Segmented,
  Switch,
  Tag,
} from './index'

it('UI-05 o campo "Digite o lance" entrega o texto digitado a quem chama', () => {
  const onSubmit = vi.fn()
  render(<MoveInput onSubmit={onSubmit} />)
  const field = screen.getByRole('textbox', { name: 'Digite o lance' })
  expect(field).toHaveAttribute('placeholder', 'ou digite: Cf3')

  fireEvent.change(field, { target: { value: '  Cf3 ' } })
  fireEvent.click(screen.getByRole('button', { name: 'Jogar' }))
  expect(onSubmit).toHaveBeenCalledTimes(1)
  expect(onSubmit).toHaveBeenCalledWith('Cf3')
  // Lance entregue: o campo fica limpo para o próximo.
  expect(field).toHaveValue('')
})

it('UI-05 o lance digitado sai com Enter, campo vazio não envia e lance recusado fica para corrigir', () => {
  const onSubmit = vi.fn(() => false)
  render(<MoveInput onSubmit={onSubmit} placeholder="ex.: Ta8" />)
  const field = screen.getByRole('textbox', { name: 'Digite o lance' })
  expect(field).toHaveAttribute('placeholder', 'ex.: Ta8')
  const form = field.closest('form')
  if (form === null) throw new Error('o campo não está num formulário')

  fireEvent.submit(form)
  fireEvent.change(field, { target: { value: '   ' } })
  fireEvent.submit(form)
  expect(onSubmit).not.toHaveBeenCalled()

  fireEvent.change(field, { target: { value: 'g1g3' } })
  fireEvent.submit(form)
  expect(onSubmit).toHaveBeenCalledWith('g1g3')
  expect(field).toHaveValue('g1g3')
})

it('UI-01 o botão principal é a pílula Ink com a setinha, e o fantasma é de vidro', () => {
  const onClick = vi.fn()
  render(
    <>
      <Button arrow onClick={onClick}>
        Jogar
      </Button>
      <Button variant="ghost" icon="bulb">
        Dica
      </Button>
      <CtaButton variant="volt" arrow to="/app">
        Fazer a primeira lição
      </CtaButton>
      <CtaButton variant="ghost" small icon="play">
        Ver as telas
      </CtaButton>
    </>,
  )
  const play = screen.getByRole('button', { name: 'Jogar' })
  expect(play).toHaveClass('pbtn')
  expect(play).toHaveAttribute('type', 'button')
  expect(play.querySelector('.ar svg.i')).not.toBeNull()
  fireEvent.click(play)
  expect(onClick).toHaveBeenCalledTimes(1)

  expect(screen.getByRole('button', { name: 'Dica' })).toHaveClass('pbtn', 'gh')
  const cta = screen.getByRole('link', { name: 'Fazer a primeira lição' })
  expect(cta).toHaveClass('btn', 'v')
  expect(cta).toHaveAttribute('href', '/app')
  expect(screen.getByRole('button', { name: 'Ver as telas' })).toHaveClass('btn', 'g', 'sm')
})

it('UI-01 cartão, etiqueta, pílula e quadrado de ícone usam as classes do design system', () => {
  const { container } = render(
    <>
      <Card night>12 dias seguidos</Card>
      <Tag>Código aberto</Tag>
      <Pill volt icon="check">
        Em dia
      </Pill>
      <IconSquare icon="knight" variant="ink" />
    </>,
  )
  expect(screen.getByText('12 dias seguidos')).toHaveClass('card', 'n')
  expect(screen.getByText('Código aberto')).toHaveClass('tag', 'glass')
  expect(screen.getByText('Em dia')).toHaveClass('pill', 'v')
  expect(container.querySelector('.ico.k svg.i')).not.toBeNull()
})

it('UI-01 os ícones são os de traço do protótipo, sempre decorativos', () => {
  expect(ICON_NAMES).toHaveLength(53)
  expect(isIconName('knight')).toBe(true)
  expect(isIconName('cavalo')).toBe(false)
  for (const name of ICON_NAMES) {
    const { container, unmount } = render(<Icon name={name} />)
    const svg = container.querySelector('svg')
    expect(svg, name).toHaveClass('i')
    expect(svg, name).toHaveAttribute('aria-hidden', 'true')
    expect(svg, name).toHaveAttribute('viewBox', '0 0 24 24')
    expect(svg?.childElementCount, name).toBeGreaterThan(0)
    unmount()
  }
})

it('UI-01 a barra de progresso enche de Volt na proporção e diz o valor a leitores de tela', () => {
  const { rerender } = render(<ProgressBar value={6} max={36} label="Progresso da trilha" />)
  const bar = screen.getByRole('progressbar', { name: 'Progresso da trilha' })
  expect(bar).toHaveAttribute('aria-valuenow', '17')
  expect(bar.firstElementChild).toHaveStyle({ width: '17%' })

  rerender(<ProgressBar value={50} max={36} label="Progresso da trilha" />)
  expect(bar).toHaveAttribute('aria-valuenow', '100')
  rerender(<ProgressBar value={3} max={0} />)
  expect(screen.getByRole('progressbar', { name: 'Progresso' })).toHaveAttribute('aria-valuenow', '0')
})

it('LES-02 o cabeçalho da tela mostra o título, a linha de apoio e o botão de fechar com nome', () => {
  const onClose = vi.fn()
  render(
    <PageHeader
      lead={<IconSquare icon="knight" variant="ink" />}
      title="O cavalo"
      subtitle="Passo 2 de 6"
      trailing={<IconButton icon="x" label="Fechar lição" onClick={onClose} />}
    />,
  )
  expect(screen.getByRole('heading', { level: 1, name: 'O cavalo' })).toBeInTheDocument()
  expect(screen.getByText('Passo 2 de 6')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Fechar lição' }))
  expect(onClose).toHaveBeenCalledTimes(1)
})

it('LES-02 a linha de lista mostra o passo com número, o concluído com check e o atual marcado', () => {
  const { container } = render(
    <>
      <ListRow number={1} state="done" title="Ver a peça" subtitle="Cavalo em g1" />
      <ListRow number={2} state="current" title="Saltar em L" subtitle="Leve o cavalo para f3" />
      <ListRow number={3} title="Capturar com o cavalo" />
    </>,
  )
  const rows = container.querySelectorAll('.les')
  expect(rows).toHaveLength(3)
  expect(rows[0]).toHaveClass('done')
  expect(rows[0]?.querySelector('.n svg.i')).not.toBeNull()
  expect(rows[1]).toHaveClass('cur')
  expect(rows[1]).toHaveAttribute('aria-current', 'step')
  expect(rows[1]?.querySelector('.n')).toHaveTextContent('2')
  expect(rows[2]?.querySelector('.n')).toHaveTextContent('3')
  expect(screen.getByText('Leve o cavalo para f3')).toBeInTheDocument()
})

it('LES-02 linha de lista e atalho com destino viram link; com ação, botão', () => {
  const onLocked = vi.fn()
  render(
    <>
      <ListRow
        icon="knight"
        state="current"
        title="O cavalo"
        subtitle="4 min"
        subtitleIcon="clock"
        to="/app/licao/o-cavalo"
      />
      <ListRow icon="crown" state="locked" title="O xeque-mate" onClick={onLocked} />
      <ActionRow icon="knight" primary title="Continuar a lição" subtitle="O cavalo" to="/app/licao/o-cavalo" />
    </>,
  )
  const lesson = screen.getByRole('link', { name: /^O cavalo/ })
  expect(lesson).toHaveClass('les', 'cur')
  expect(lesson).toHaveAttribute('href', '/app/licao/o-cavalo')
  expect(lesson.querySelector('.ico.k')).not.toBeNull()

  const locked = screen.getByRole('button', { name: /O xeque-mate/ })
  expect(locked).toHaveClass('les', 'lock')
  fireEvent.click(locked)
  expect(onLocked).toHaveBeenCalledTimes(1)

  const shortcut = screen.getByRole('link', { name: /Continuar a lição/ })
  expect(shortcut).toHaveClass('abtn', 'p')
  expect(shortcut.querySelector('.go svg.i')).not.toBeNull()
})

it('UI-02 a chave e a escolha em pílula dizem o estado a leitores de tela e avisam a troca', () => {
  const onToggle = vi.fn()
  const onTheme = vi.fn()
  render(
    <>
      <Switch checked label="Mostrar o Pip" hint="O texto das mensagens continua" onChange={onToggle} />
      <Segmented
        label="Tema"
        value="system"
        onChange={onTheme}
        options={[
          { value: 'system', label: 'Sistema' },
          { value: 'light', label: 'Claro', icon: 'sun' },
          { value: 'dark', label: 'Escuro', icon: 'moon' },
        ]}
      />
    </>,
  )
  const toggle = screen.getByRole('switch', { name: /Mostrar o Pip/ })
  expect(toggle).toHaveAttribute('aria-checked', 'true')
  fireEvent.click(toggle)
  expect(onToggle).toHaveBeenCalledWith(false)

  const group = screen.getByRole('group', { name: 'Tema' })
  expect(group).toHaveClass('seg')
  expect(screen.getByRole('button', { name: 'Sistema' })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('button', { name: 'Escuro' })).toHaveAttribute('aria-pressed', 'false')
  fireEvent.click(screen.getByRole('button', { name: 'Escuro' }))
  expect(onTheme).toHaveBeenCalledWith('dark')
})
