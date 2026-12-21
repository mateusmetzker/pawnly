import type { ComponentType } from 'react'
import type { IconName } from '../ui'

/**
 * O contrato de uma feature. Cada pasta `features/<nome>/` tem um
 * `feature.ts` que exporta por padrão `defineFeature({...})`. O registro
 * (`app/registry.ts`) junta todas por glob: uma feature nova entra na
 * navegação, na tela inicial e nos ajustes só por existir, sem editar nenhum
 * arquivo comum.
 */

/** As quatro abas do celular, nesta ordem. */
export const TAB_IDS = ['inicio', 'trilha', 'treinar', 'progresso'] as const
export type TabId = (typeof TAB_IDS)[number]

export interface FeatureRoute {
  /**
   * Caminho completo, com `:param` (ex.: `/app/licao/:id`). Rota sob `/app`
   * fica dentro da casca (abas e barra lateral); as outras (`/`,
   * `/privacidade`) são páginas soltas.
   */
  path: string
  Component: ComponentType
  /** Tela de foco (a lição, por exemplo): no celular, sem as abas do rodapé. */
  immersive?: boolean
}

export interface FeatureNav {
  /** Chave i18n do rótulo. */
  labelKey: string
  icon: IconName
  /**
   * Ordem na barra lateral e nas abas. Reservadas: início 10, trilha 20, hub
   * Treinar 25, quebra-cabeças 30, aberturas 40, jogar 50, progresso 60.
   */
  order: number
  /** A aba do celular que fica marcada nas rotas desta feature. */
  tab: TabId
  /**
   * `treinar`: a feature entra no hub Treinar e na barra lateral, e no celular
   * fica debaixo da aba Treinar em vez de ter aba própria.
   */
  group?: 'treinar'
  /**
   * Só para a feature que é o hub de um grupo: vira aba quando o grupo tem
   * alguma feature, e não entra na barra lateral (lá os itens do grupo
   * aparecem direto).
   */
  hubOf?: 'treinar'
}

export interface HomeCard {
  /** Mesma numeração de `nav.order`. */
  order: number
  /** Um cartão da tela inicial. Lê o que precisa de `useSnapshot()` e do conteúdo. */
  Component: ComponentType
}

export interface SettingsLink {
  labelKey: string
  to: string
  icon: IconName
  order: number
}

export interface Feature {
  /** O nome da pasta da feature. */
  id: string
  routes: FeatureRoute[]
  nav?: FeatureNav
  /** Um cartão da tela inicial, ou mais de um (cada um com a sua ordem). */
  homeCard?: HomeCard | HomeCard[]
  /** Links que a feature põe na tela de ajustes (conta, instalar, privacidade). */
  settingsLinks?: SettingsLink[]
}

export function defineFeature(feature: Feature): Feature {
  return feature
}

/** O caminho sem os parâmetros: `/app/licao/:id` vira `/app/licao`. */
export function routeBase(path: string): string {
  const index = path.indexOf('/:')
  return index === -1 ? path : path.slice(0, index)
}

/** Diz se a rota fica dentro da casca do app. */
export function isAppRoute(path: string): boolean {
  return path === '/app' || path.startsWith('/app/')
}
