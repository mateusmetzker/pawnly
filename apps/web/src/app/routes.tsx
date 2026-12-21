import { Navigate, type RouteObject, useRouteError } from 'react-router'
import { t } from '../lib/i18n'
import { PipEmpty } from '../ui'
import { AppShell } from './AppShell'
import type { Registry } from './registry'

/** Rota que não existe: o Pip, uma frase e o caminho de volta. */
export function NotFound() {
  return (
    <PipEmpty mood="pensando" text={t('app.notFound.pip')} action={{ label: t('app.notFound.action'), to: '/app' }} />
  )
}

/** Erro inesperado numa tela: a casca continua de pé e a pessoa pode tentar de novo. */
function Crash() {
  const error = useRouteError()
  if (import.meta.env.DEV) console.error(error)
  return (
    <PipEmpty
      mood="pensando"
      text={t('app.crash.text')}
      action={{ label: t('app.crash.action'), onClick: () => window.location.reload(), icon: 'sync' }}
    />
  )
}

/**
 * As rotas do app, montadas do registro. As de `/app` ficam dentro da casca;
 * as outras são páginas soltas. Enquanto nenhuma feature registrar `/`, a raiz
 * leva para `/app`.
 */
export function buildRoutes(registry: Registry): RouteObject[] {
  const hasRoot = registry.pageRoutes.some((route) => route.path === '/')
  return [
    {
      path: '/app',
      element: <AppShell />,
      errorElement: <Crash />,
      children: [
        ...registry.appRoutes.map((route) =>
          route.path === '/app'
            ? { index: true as const, Component: route.Component, errorElement: <Crash /> }
            : { path: route.path, Component: route.Component, errorElement: <Crash /> },
        ),
        { path: '*', element: <NotFound /> },
      ],
    },
    ...registry.pageRoutes.map((route) => ({ path: route.path, Component: route.Component, errorElement: <Crash /> })),
    ...(hasRoot ? [] : [{ path: '/', element: <Navigate to="/app" replace /> }]),
    { path: '*', element: <NotFound /> },
  ]
}
