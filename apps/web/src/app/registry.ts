import type { ShellItem } from '../ui'
import { type Feature, type FeatureRoute, type HomeCard, isAppRoute, routeBase, type SettingsLink } from './feature'

/**
 * O registro: tudo que as features declaram, junto e em ordem. Montado por
 * glob; não há lista escrita à mão.
 */
export interface Registry {
  features: Feature[]
  /** Rotas sob `/app`, dentro da casca. */
  appRoutes: FeatureRoute[]
  /** Páginas fora da casca (`/`, `/privacidade`, `/licencas`). */
  pageRoutes: FeatureRoute[]
  /**
   * Itens de navegação da casca, na ordem de `nav.order`, com a chave do rótulo.
   * `ShellLayout` separa abas e barra lateral sem mudar a ordem; por isso o hub
   * Treinar usa a ordem 25, entre a trilha e o progresso.
   */
  navItems: (Omit<ShellItem, 'label'> & { labelKey: string })[]
  /** As features do hub Treinar, em ordem. */
  trainItems: { id: string; to: string; labelKey: string; icon: ShellItem['icon'] }[]
  homeCards: (HomeCard & { id: string })[]
  settingsLinks: SettingsLink[]
  /** Os caminhos (sem parâmetros) das telas de foco. */
  immersiveBases: string[]
}

function byOrder<T extends { order: number }>(a: T, b: T): number {
  return a.order - b.order
}

/** Monta o registro a partir das features. Falha com id, rota ou ordem repetidos: dois slices não podem colidir em silêncio. */
export function buildRegistry(input: readonly Feature[]): Registry {
  const features = [...input].sort(
    (a, b) => (a.nav?.order ?? 1000) - (b.nav?.order ?? 1000) || a.id.localeCompare(b.id),
  )

  const ids = new Set<string>()
  const paths = new Map<string, string>()
  const orders = new Map<number, string>()
  for (const feature of features) {
    if (ids.has(feature.id)) throw new Error(`registro: feature repetida: "${feature.id}"`)
    ids.add(feature.id)
    for (const route of feature.routes) {
      const owner = paths.get(route.path)
      if (owner !== undefined) throw new Error(`registro: a rota ${route.path} está em "${owner}" e em "${feature.id}"`)
      paths.set(route.path, feature.id)
    }
    if (feature.nav) {
      if (feature.routes.length === 0) throw new Error(`registro: "${feature.id}" tem navegação e nenhuma rota`)
      if (feature.nav.group !== undefined && feature.nav.tab !== feature.nav.group) {
        throw new Error(`registro: "${feature.id}" está no grupo ${feature.nav.group} e marca a aba ${feature.nav.tab}`)
      }
      const other = orders.get(feature.nav.order)
      if (other !== undefined) {
        throw new Error(`registro: "${other}" e "${feature.id}" usam a mesma ordem ${feature.nav.order}`)
      }
      orders.set(feature.nav.order, feature.id)
    }
  }

  const routes = features.flatMap((feature) => feature.routes)
  const withNav = features.filter((feature) => feature.nav !== undefined)
  const first = (feature: Feature): string => (feature.routes[0] as FeatureRoute).path
  const bases = (feature: Feature): string[] => feature.routes.map((route) => routeBase(route.path))

  const navItems: Registry['navItems'] = []
  for (const feature of withNav) {
    const nav = feature.nav as NonNullable<Feature['nav']>
    const to = first(feature)
    const own = bases(feature).filter((base) => base !== to)
    if (nav.hubOf !== undefined) {
      const members = withNav.filter((other) => other.nav?.group === nav.hubOf)
      // O hub só vira aba quando o grupo tem alguma feature; na barra lateral ele nunca entra.
      if (members.length === 0) continue
      navItems.push({
        to,
        labelKey: nav.labelKey,
        icon: nav.icon,
        tab: true,
        side: false,
        match: [...own, ...members.flatMap(bases)],
      })
    } else if (nav.group !== undefined) {
      navItems.push({ to, labelKey: nav.labelKey, icon: nav.icon, tab: false, side: true, match: own })
    } else {
      navItems.push({ to, labelKey: nav.labelKey, icon: nav.icon, tab: true, side: true, match: own })
    }
  }
  return {
    features,
    appRoutes: routes.filter((route) => isAppRoute(route.path)),
    pageRoutes: routes.filter((route) => !isAppRoute(route.path)),
    navItems,
    trainItems: withNav
      .filter((feature) => feature.nav?.group === 'treinar')
      .map((feature) => ({
        id: feature.id,
        to: first(feature),
        labelKey: (feature.nav as NonNullable<Feature['nav']>).labelKey,
        icon: (feature.nav as NonNullable<Feature['nav']>).icon,
      })),
    homeCards: features
      .flatMap((feature) => [feature.homeCard ?? []].flat().map((card) => ({ ...card, id: feature.id })))
      .sort(byOrder),
    settingsLinks: features.flatMap((feature) => feature.settingsLinks ?? []).sort(byOrder),
    immersiveBases: routes.filter((route) => route.immersive).map((route) => routeBase(route.path)),
  }
}

const modules = import.meta.glob<Feature>('../features/*/feature.ts', { eager: true, import: 'default' })

/** O registro do app: todas as pastas de `features/` que têm `feature.ts`. */
export const registry: Registry = buildRegistry(Object.values(modules))
