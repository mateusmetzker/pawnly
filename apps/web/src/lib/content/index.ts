import type { Lesson, Opening, OpeningList, Roadmap, TrailView } from '@pawnly/core'
import { callApi, ROUTES } from '../api'
import { createResourceCache, type Loaded, useResource } from './resource'

export {
  createResourceCache,
  type Loaded,
  type LoadStatus,
  type ResourceCache,
  useResource,
} from './resource'

/**
 * Conteúdo servido pela api: trilha, lições e aberturas. Chega na ordem do
 * conteúdo e nunca é reordenado nem filtrado na tela.
 */

/** O cache de conteúdo do app. O store lê a trilha e as aberturas daqui para montar o snapshot. */
export const contentCache = createResourceCache()

export const CONTENT_KEYS = {
  trail: 'trail',
  openings: 'openings',
  roadmap: 'roadmap',
  lesson: (id: string) => `lesson:${id}`,
  opening: (id: string) => `opening:${id}`,
} as const

const loaders = {
  trail: () => callApi(ROUTES.contentTrail),
  openings: () => callApi(ROUTES.contentOpenings),
  roadmap: () => callApi(ROUTES.contentRoadmap),
  lesson: (id: string) => () => callApi(ROUTES.contentLesson, { params: { id } }),
  opening: (id: string) => () => callApi(ROUTES.contentOpening, { params: { id } }),
}

/** Carrega a trilha e a lista de aberturas, que o snapshot usa. `force` tenta de novo depois de erro. */
export function loadProgressContent(force = false): Promise<void> {
  return Promise.all([
    contentCache.load(CONTENT_KEYS.trail, loaders.trail, force),
    contentCache.load(CONTENT_KEYS.openings, loaders.openings, force),
    // O roteiro entra junto para já estar no aparelho quando a rede faltar (RGM-08).
    contentCache.load(CONTENT_KEYS.roadmap, loaders.roadmap, force),
  ]).then(() => undefined)
}

export function useTrail(): Loaded<TrailView> {
  return useResource(contentCache, CONTENT_KEYS.trail, loaders.trail)
}

export function useLesson(id: string | undefined): Loaded<Lesson> {
  return useResource(contentCache, id === undefined ? null : CONTENT_KEYS.lesson(id), loaders.lesson(id ?? ''))
}

export function useOpenings(): Loaded<OpeningList> {
  return useResource(contentCache, CONTENT_KEYS.openings, loaders.openings)
}

export function useRoadmap(): Loaded<Roadmap> {
  return useResource(contentCache, CONTENT_KEYS.roadmap, loaders.roadmap)
}

export function useOpening(id: string | undefined): Loaded<Opening> {
  return useResource(contentCache, id === undefined ? null : CONTENT_KEYS.opening(id), loaders.opening(id ?? ''))
}
