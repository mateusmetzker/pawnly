import { routeBase } from '../../app/feature'
import { useRegistry } from '../../app/useRegistry'

/**
 * O endereço do repositório público. Vazio enquanto o repositório não existe: este é o único
 * lugar a preencher. Com o endereço, os botões viram links e o comando de clonar fica completo.
 */
export const REPO = { url: '' }

/** As telas do app para onde a apresentação leva. */
export const APP = {
  home: '/app',
  trail: '/app/trilha',
  puzzles: '/app/quebra-cabecas',
  openings: '/app/aberturas',
  play: '/app/jogar',
  progress: '/app/progresso',
  install: '/app/instalar',
  daily: '/app/lance',
} as const

/**
 * Devolve o caminho da tela do app, ou o início do app quando a feature dona da tela não está
 * registrada. Assim nenhum botão da apresentação leva a uma tela que não existe.
 */
export function useAppPath(): (path: string) => string {
  const { appRoutes } = useRegistry()
  return (path) => (appRoutes.some((route) => routeBase(route.path) === path) ? path : APP.home)
}
