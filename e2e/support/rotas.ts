import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Todas as rotas do app (design, "Features da web"), cada uma com a pasta de feature que a
 * serve. A matriz de telas percorre `rotasPresentes()`: só as rotas cuja pasta existe no
 * checkout. Assim ela cresce sozinha a cada slice e cobre todas no fim.
 */

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const FEATURES = join(RAIZ, 'apps', 'web', 'src', 'features')
const CONTEUDO = join(RAIZ, 'packages', 'content', 'data')

export interface Rota {
  /** O caminho como o roteador declara, com `:id` quando tem parâmetro. */
  caminho: string
  /** A pasta em `apps/web/src/features/`. */
  feature: string
  /** Fica dentro da casca do app (abas no celular, barra lateral no desktop). */
  casca: boolean
}

export const ROTAS: readonly Rota[] = [
  { caminho: '/app', feature: 'inicio', casca: true },
  { caminho: '/app/trilha', feature: 'trilha', casca: true },
  { caminho: '/app/licao/:id', feature: 'trilha', casca: true },
  { caminho: '/app/treinar', feature: 'treinar', casca: true },
  { caminho: '/app/quebra-cabecas', feature: 'quebra-cabecas', casca: true },
  { caminho: '/app/aberturas', feature: 'aberturas', casca: true },
  { caminho: '/app/aberturas/:id', feature: 'aberturas', casca: true },
  { caminho: '/app/jogar', feature: 'partida', casca: true },
  { caminho: '/app/progresso', feature: 'progresso', casca: true },
  { caminho: '/app/roadmap', feature: 'roadmap', casca: true },
  { caminho: '/app/entrar', feature: 'conta', casca: true },
  { caminho: '/app/criar-conta', feature: 'conta', casca: true },
  { caminho: '/app/conta', feature: 'conta', casca: true },
  { caminho: '/app/conta/retorno', feature: 'conta', casca: true },
  { caminho: '/app/ajustes', feature: 'ajustes', casca: true },
  { caminho: '/app/instalar', feature: 'instalar', casca: true },
  { caminho: '/', feature: 'landing', casca: false },
  { caminho: '/privacidade', feature: 'privacidade', casca: false },
  { caminho: '/licencas', feature: 'licencas', casca: false },
]

function lerJson(arquivo: string): unknown {
  try {
    return JSON.parse(readFileSync(arquivo, 'utf8'))
  } catch {
    return null
  }
}

/** A primeira lição da trilha do conteúdo deste checkout. */
export function primeiraLicao(): string | null {
  const trilha = lerJson(join(CONTEUDO, 'trail.json')) as { levels?: { lessons?: unknown[] }[] } | null
  for (const nivel of trilha?.levels ?? []) {
    const id = nivel.lessons?.[0]
    if (typeof id === 'string') return id
  }
  return null
}

/** A primeira abertura do conteúdo deste checkout, na ordem dos arquivos. */
export function primeiraAbertura(): string | null {
  const pasta = join(CONTEUDO, 'openings')
  if (!existsSync(pasta)) return null
  for (const arquivo of readdirSync(pasta).sort()) {
    if (!arquivo.endsWith('.json')) continue
    const abertura = lerJson(join(pasta, arquivo)) as { id?: unknown } | null
    if (typeof abertura?.id === 'string') return abertura.id
  }
  return null
}

/** O id de exemplo de uma rota com `:id`, tirado do conteúdo real; o fixo só vale sem conteúdo. */
function idDeExemplo(rota: Rota): string {
  if (rota.caminho.startsWith('/app/licao/')) return primeiraLicao() ?? 'o-peao'
  if (rota.caminho.startsWith('/app/aberturas/')) return primeiraAbertura() ?? 'italiana'
  return 'exemplo'
}

/** O endereço para abrir a rota: o caminho com um id que existe no lugar de `:id`. */
export function enderecoDe(rota: Rota): string {
  return rota.caminho.replace(':id', encodeURIComponent(idDeExemplo(rota)))
}

export function featureExiste(feature: string): boolean {
  return existsSync(join(FEATURES, feature))
}

/** As rotas cuja pasta de feature existe neste checkout. */
export function rotasPresentes(): Rota[] {
  return ROTAS.filter((rota) => featureExiste(rota.feature))
}
