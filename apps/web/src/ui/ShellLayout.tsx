import { type ReactNode, useSyncExternalStore } from 'react'
import { t } from '../lib/i18n'
import { cx } from './cx'
import { Icon, type IconName } from './Icon'
import { UiLink } from './Link'
import { Mark } from './Mark'

export interface ShellItem {
  /** Caminho da rota, ex.: `/app/trilha`. */
  to: string
  /** Rótulo já traduzido. */
  label: string
  icon: IconName
  /** Entra nas abas do celular. */
  tab?: boolean
  /** Entra na barra lateral do desktop. Padrão: sim. */
  side?: boolean
  /** Outros caminhos que deixam este item marcado (a aba Treinar nas telas do grupo, por exemplo). */
  match?: readonly string[]
}

export interface ShellLayoutProps {
  items: readonly ShellItem[]
  /** O caminho atual (`location.pathname`); marca o item com `aria-current="page"`. */
  currentPath: string
  children?: ReactNode
  /** Faixa acima do conteúdo: aviso de offline, aviso de armazenamento. */
  header?: ReactNode
  /** Fim da barra lateral do desktop: cartão da sequência, linha da conta. */
  sideFooter?: ReactNode
  /** Para onde a marca leva. Padrão: o primeiro item. */
  homeTo?: string
  /** Tela de foco (a lição, por exemplo): no celular, sem as abas do rodapé. */
  immersive?: boolean
  className?: string
}

/** A barra lateral entra a partir de 1024 px, como no protótipo. */
export const WIDE_QUERY = '(min-width: 1024px)'

function subscribeWide(notify: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {}
  const media = window.matchMedia(WIDE_QUERY)
  media.addEventListener('change', notify)
  return () => media.removeEventListener('change', notify)
}

function isWide(): boolean {
  return (
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(WIDE_QUERY).matches
  )
}

function covers(path: string, base: string): boolean {
  return path === base || path.startsWith(`${base}/`)
}

/**
 * O item do caminho atual: vale o caminho mais comprido que cobre a rota. Um item que é pai de
 * outros (o início em `/app`) só vale no próprio caminho, senão ficaria marcado em toda tela.
 */
function currentOf(items: readonly ShellItem[], path: string): ShellItem | null {
  let best: ShellItem | null = null
  let bestLength = -1
  for (const item of items) {
    const isParent = items.some((other) => other !== item && other.to.startsWith(`${item.to}/`))
    const bases = [item.to, ...(item.match ?? [])]
    for (const base of bases) {
      const hit = base === item.to && isParent ? path === base : covers(path, base)
      if (hit && base.length > bestLength) {
        best = item
        bestLength = base.length
      }
    }
  }
  return best
}

/**
 * Casca do app, só de apresentação: abas de vidro no rodapé no celular e barra lateral de vidro
 * a partir de 1024 px. Quem chama entrega os itens (do registro de features) e o caminho atual.
 */
export function ShellLayout({
  items,
  currentPath,
  children,
  header,
  sideFooter,
  homeTo,
  immersive,
  className,
}: ShellLayoutProps) {
  const wide = useSyncExternalStore(subscribeWide, isWide, () => false)
  const tabs = items.filter((item) => item.tab === true)
  const sideItems = items.filter((item) => item.side !== false)
  const showTabs = !wide && !immersive && tabs.length > 0
  // No celular só as abas contam: a rota de um item que não é aba marca a aba que a cobre.
  const current = currentOf(wide ? sideItems : tabs, currentPath)
  const home = homeTo ?? items[0]?.to ?? '/'

  const link = (item: ShellItem) => (
    <UiLink key={item.to} to={item.to} aria-current={item === current ? 'page' : undefined}>
      <Icon name={item.icon} />
      {item.label}
    </UiLink>
  )

  return (
    <div className={cx('shell', wide && 'wide', showTabs && 'has-tabs', className)}>
      <div className="app">
        {wide ? (
          <aside className="side glass" aria-label={t('ui.shell.side')}>
            <UiLink className="sbrand" to={home} aria-label={t('ui.brand.home')}>
              <Mark />
              <b>{t('ui.brand.name')}</b>
            </UiLink>
            <nav className="sn" aria-label={t('ui.shell.nav')}>
              {sideItems.map(link)}
            </nav>
            {sideFooter}
          </aside>
        ) : null}
        <main className="shell-main">
          {header}
          {children}
        </main>
      </div>
      {showTabs ? (
        <nav className="tabs" aria-label={t('ui.shell.tabs')}>
          {tabs.map(link)}
        </nav>
      ) : null}
    </div>
  )
}
