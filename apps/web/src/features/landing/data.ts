/**
 * Os fatos que a apresentação mostra. Os testes conferem cada número contra
 * `packages/content`: se o conteúdo mudar, o teste avisa que a página ficou para trás.
 */

/** Cada abertura, quantas variações tem e quantas já passaram pela mão de um enxadrista. */
export const OPENINGS = [
  { id: 'italiana', variations: 3, reviewed: 0 },
  { id: 'espanhola', variations: 4, reviewed: 0 },
  { id: 'gambito-da-dama', variations: 3, reviewed: 0 },
  { id: 'siciliana', variations: 3, reviewed: 0 },
  { id: 'francesa', variations: 3, reviewed: 0 },
  { id: 'caro-kann', variations: 4, reviewed: 0 },
  { id: 'gambito-recusado', variations: 3, reviewed: 0 },
  { id: 'eslava', variations: 3, reviewed: 0 },
  { id: 'india-do-rei', variations: 3, reviewed: 0 },
  { id: 'contra-siciliana', variations: 3, reviewed: 0 },
  { id: 'contra-francesa', variations: 3, reviewed: 0 },
  { id: 'contra-caro-kann', variations: 3, reviewed: 0 },
] as const

export const VARIATIONS = OPENINGS.reduce((sum, opening) => sum + opening.variations, 0)
export const REVIEWED = OPENINGS.reduce((sum, opening) => sum + opening.reviewed, 0)

export const TOTALS = { lessons: 36, puzzles: 600, openings: OPENINGS.length, levels: 8, phases: 8 } as const

/** O arquivo que a pessoa abre para ajudar em cada frente. */
export const AREAS = [
  { id: 'core', path: 'packages/core' },
  { id: 'content', path: 'packages/content' },
  { id: 'web', path: 'apps/web' },
  { id: 'api', path: 'apps/api' },
  { id: 'mobile', path: 'apps/mobile' },
  { id: 'e2e', path: 'e2e' },
] as const

export const PATHS = {
  openings: 'packages/content/data/openings/',
  lessons: 'packages/content/data/lessons/',
  texts: 'apps/web/src/features/*/i18n/pt-BR.json',
  loader: 'apps/web/src/lib/i18n/index.ts',
} as const

/** Os comandos do README para rodar no modo de desenvolvimento, em ordem. */
export const COMMANDS = [
  { id: 'install', command: 'npm ci' },
  { id: 'api', command: 'DATABASE_URL=pglite: npm run dev:api' },
  { id: 'web', command: 'npm run dev:web' },
  { id: 'gate', command: 'npm run gate' },
] as const

/** O comando de clonar: com o endereço do repositório, ou com o lugar dele marcado. */
export function cloneCommand(url: string, placeholder: string): string {
  return `git clone ${url || placeholder} pawnly && cd pawnly`
}
