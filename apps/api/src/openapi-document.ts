import { fileURLToPath } from 'node:url'
import type { Content } from '@pawnly/content'
import { buildApp } from './app'
import { baseConfig } from './config'
import type { Db } from './db'
import { renderOpenApi } from './plugins/openapi'

/** Onde o contrato fica commitado (API-02). */
export const OPENAPI_FILE = fileURLToPath(new URL('../../../openapi/pawnly-v1.json', import.meta.url))

const noDatabase = (): never => {
  throw new Error('o gerador do OpenAPI não tem banco')
}

const NO_DB: Db = {
  query: noDatabase,
  exec: noDatabase,
  transaction: noDatabase,
  session: noDatabase,
  close: async () => {},
}

const NO_CONTENT: Content = { trail: { levels: [] }, lessons: {}, openings: [], puzzles: [] }

/**
 * Monta a api sem banco e sem conteúdo e devolve o documento OpenAPI em texto.
 * O documento depende só do contrato: mesma entrada, mesmos bytes.
 */
export async function buildOpenApiDocument(): Promise<string> {
  const app = await buildApp({
    db: NO_DB,
    content: NO_CONTENT,
    config: baseConfig(),
    clock: () => new Date(0),
    random: () => 0,
  })
  try {
    return await renderOpenApi(app)
  } finally {
    await app.close()
  }
}
