import { type AnchorHTMLAttributes, type ComponentType, createContext, type ReactNode, useContext } from 'react'

export type UiLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & {
  to: string
  children?: ReactNode
}

/** Componente de link que o kit usa em botões, linhas e navegação. */
export type LinkComponent = ComponentType<UiLinkProps>

function PlainLink({ to, children, ...rest }: UiLinkProps) {
  return (
    <a href={to} {...rest}>
      {children}
    </a>
  )
}

/**
 * Por padrão o kit navega com `<a href>`. A casca troca pelo link do roteador
 * uma vez só: `<LinkProvider component={Link}>`.
 */
export const LinkContext = createContext<LinkComponent>(PlainLink)

export function LinkProvider({ component, children }: { component: LinkComponent; children: ReactNode }) {
  return <LinkContext.Provider value={component}>{children}</LinkContext.Provider>
}

export function UiLink(props: UiLinkProps) {
  const Component = useContext(LinkContext)
  return <Component {...props} />
}
