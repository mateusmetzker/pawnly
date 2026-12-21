import { useMemo } from 'react'
import { createBrowserRouter, Link, RouterProvider } from 'react-router'
import { useSettings } from '../lib/settings'
import { LinkProvider, PipVisibilityContext, type UiLinkProps } from '../ui'
import { registry as appRegistry, type Registry } from './registry'
import { buildRoutes } from './routes'
import { RegistryContext } from './useRegistry'

/** Os links do kit navegam pelo roteador, sem recarregar a página. */
function RouterLink({ to, children, ...rest }: UiLinkProps) {
  return (
    <Link to={to} {...rest}>
      {children}
    </Link>
  )
}

type Router = ReturnType<typeof createBrowserRouter>

export interface AppProps {
  /** Roteador pronto. Os testes passam um `createMemoryRouter`. */
  router?: Router
  /** O registro de features. Padrão: o do app, montado por glob. */
  registry?: Registry
}

/** A raiz da interface: o ajuste "Mostrar o Pip", os links do kit e as rotas do registro. */
export function App({ router, registry = appRegistry }: AppProps) {
  const settings = useSettings()
  const active = useMemo(() => router ?? createBrowserRouter(buildRoutes(registry)), [router, registry])
  return (
    <RegistryContext.Provider value={registry}>
      <PipVisibilityContext.Provider value={settings.showPip}>
        <LinkProvider component={RouterLink}>
          <RouterProvider router={active} />
        </LinkProvider>
      </PipVisibilityContext.Provider>
    </RegistryContext.Provider>
  )
}
