import { createContext, type ReactNode, useContext, useEffect, useState } from 'react'
import { t } from '../../lib/i18n'
import { effectiveTheme, updateSettings, useSettings } from '../../lib/settings'
import {
  CtaButton,
  cx,
  Icon,
  type IconName,
  type LinkComponent,
  LinkContext,
  LinkProvider,
  Mark,
  UiLink,
  type UiLinkProps,
} from '../../ui'
import { APP, useAppPath } from './links'

/**
 * O que a apresentação, a privacidade e as licenças têm em comum: a navegação em pílula, o rodapé,
 * o botão de tema e o título da aba.
 */

function Anchor({ to, children, ...rest }: UiLinkProps) {
  return (
    <a href={to} {...rest}>
      {children}
    </a>
  )
}

/** O link da casca (o do roteador), guardado antes de a página trocar o link do kit pelo dela. */
const ShellLinkContext = createContext<LinkComponent>(Anchor)

function PageLink(props: UiLinkProps) {
  const ShellLink = useContext(ShellLinkContext)
  return props.to.startsWith('#') ? <Anchor {...props} /> : <ShellLink {...props} />
}

/** Dentro da página, link de âncora (`#secao`) é do navegador; os outros seguem com o link da casca. */
export function PageLinks({ children }: { children: ReactNode }) {
  const shellLink = useContext(LinkContext)
  return (
    <ShellLinkContext.Provider value={shellLink}>
      <LinkProvider component={PageLink}>{children}</LinkProvider>
    </ShellLinkContext.Provider>
  )
}

/** Põe o título da página na aba enquanto ela está aberta. */
export function useTitle(title: string): void {
  useEffect(() => {
    const previous = document.title
    document.title = title
    return () => {
      document.title = previous
    }
  }, [title])
}

function Brand({ to }: { to: string }) {
  return (
    <UiLink className="brand" to={to} aria-label={t('ui.brand.home')}>
      <Mark />
      <span className="wm">
        <b>{t('ui.brand.name')}</b>
        <span>{t('landing.nav.sub')}</span>
      </span>
    </UiLink>
  )
}

/** Troca entre claro e escuro e guarda a escolha, como o ajuste de tema do app (UI-02). */
function ThemeToggle() {
  const dark = effectiveTheme(useSettings()) === 'dark'
  return (
    <button
      className="ib"
      type="button"
      aria-pressed={dark}
      aria-label={t(dark ? 'landing.nav.toLight' : 'landing.nav.toDark')}
      onClick={() => updateSettings({ theme: dark ? 'light' : 'dark' })}
    >
      <Icon name={dark ? 'sun' : 'moon'} />
    </button>
  )
}

const SECTIONS = ['licao', 'recursos', 'mascote', 'telas', 'desktop', 'duvidas'] as const
const PAGES = [
  { to: '/', key: 'landing.footer.home' },
  { to: '/privacidade', key: 'landing.footer.privacy' },
  { to: '/licencas', key: 'landing.footer.licenses' },
] as const

/** A navegação em pílula de vidro. Na apresentação leva às seções; nas outras páginas, às páginas. */
export function SiteNav({ sections }: { sections?: boolean }) {
  const [raised, setRaised] = useState(false)
  useEffect(() => {
    const onScroll = () => setRaised(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header className="navw">
      <div className="wrap">
        <nav className={cx('nav', 'glass', raised && 'up')} aria-label={t('landing.nav.label')}>
          <Brand to={sections ? '#inicio' : '/'} />
          <div className="links">
            {sections
              ? SECTIONS.map((id) => (
                  <a key={id} href={`#${id}`}>
                    {t(`landing.nav.${id}`)}
                  </a>
                ))
              : PAGES.map((page) => (
                  <UiLink key={page.to} to={page.to}>
                    {t(page.key)}
                  </UiLink>
                ))}
          </div>
          <div className="right">
            <ThemeToggle />
            <CtaButton small arrow to={APP.home}>
              {t(sections ? 'landing.nav.start' : 'landing.nav.openApp')}
            </CtaButton>
          </div>
        </nav>
      </div>
    </header>
  )
}

const PRODUCT = [
  { id: 'lessons', icon: 'cap', to: APP.trail },
  { id: 'puzzles', icon: 'puzzle', to: APP.puzzles },
  { id: 'openings', icon: 'book', to: APP.openings },
  { id: 'play', icon: 'knight', to: APP.play },
  { id: 'progress', icon: 'chart', to: APP.progress },
  { id: 'install', icon: 'download', to: APP.install },
] as const satisfies readonly { id: string; icon: IconName; to: string }[]

const ON_PAGE = [
  { id: 'mascot', icon: 'smile', hash: '#mascote' },
  { id: 'desktop', icon: 'monitor', hash: '#desktop' },
  { id: 'empty', icon: 'zzz', hash: '#vazios' },
  { id: 'themes', icon: 'moon', hash: '#temas' },
  { id: 'details', icon: 'spark', hash: '#detalhes' },
] as const satisfies readonly { id: string; icon: IconName; hash: string }[]

/** O rodapé: as áreas do app, as seções da apresentação e as páginas do projeto. */
export function SiteFooter({ sections }: { sections?: boolean }) {
  const appPath = useAppPath()
  return (
    <footer className="foot wrap">
      <div className="cols">
        <div className="fbr">
          <Brand to={sections ? '#inicio' : '/'} />
          <p>{t('landing.footer.about')}</p>
        </div>
        <nav aria-label={t('landing.footer.product')}>
          <h3>{t('landing.footer.product')}</h3>
          <ul>
            {PRODUCT.map((item) => (
              <li key={item.id}>
                <UiLink to={appPath(item.to)}>
                  <Icon name={item.icon} />
                  {t(`landing.footer.${item.id}`)}
                </UiLink>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label={t('landing.footer.page')}>
          <h3>{t('landing.footer.page')}</h3>
          <ul>
            {ON_PAGE.map((item) => (
              <li key={item.id}>
                <UiLink to={sections ? item.hash : `/${item.hash}`}>
                  <Icon name={item.icon} />
                  {t(`landing.footer.${item.id}`)}
                </UiLink>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label={t('landing.footer.project')}>
          <h3>{t('landing.footer.project')}</h3>
          <ul>
            <li>
              <UiLink to="/privacidade">
                <Icon name="shield" />
                {t('landing.footer.privacy')}
              </UiLink>
            </li>
            <li>
              <UiLink to="/licencas">
                <Icon name="scale" />
                {t('landing.footer.licenses')}
              </UiLink>
            </li>
            <li>
              <span>
                <Icon name="pawn" />
                {t('landing.footer.art')}
              </span>
            </li>
            <li>
              <span>
                <Icon name="code" />
                {t('landing.footer.font')}
              </span>
            </li>
          </ul>
        </nav>
        <div className="legal">
          <span>
            {sections ? `${t('landing.footer.sample')} ` : null}
            {t('landing.footer.noThird')}
          </span>
          <span>{t('landing.footer.license')}</span>
        </div>
      </div>
    </footer>
  )
}
