import { webcrypto } from 'node:crypto'
import { loadContent } from '@pawnly/content'
import type { Rng } from '@pawnly/core'
import { buildApp } from './app'
import { loadConfig } from './config'
import { type Db, MIGRATIONS_DIR, migrate, pgDb, pgliteDb } from './db'

/** Aleatoriedade do sistema (tokens de sessão, sorteios), no formato do core: um número em [0, 1). */
const secureRandom: Rng = () => (webcrypto.getRandomValues(new Uint32Array(1))[0] as number) / 2 ** 32

/** O banco pode demorar uns segundos a aceitar conexão depois de o container subir. */
async function waitForDb(db: Db, tries = 15, delayMs = 2000): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      await db.query('SELECT 1')
      return
    } catch (error) {
      if (attempt >= tries) throw error
      await new Promise((resolve) => setTimeout(resolve, delayMs))
    }
  }
}

async function main(): Promise<void> {
  const config = loadConfig(process.env)
  const db = config.databaseUrl.startsWith('pglite:') ? pgliteDb() : pgDb(config.databaseUrl)
  await waitForDb(db)
  const applied = await migrate(db, MIGRATIONS_DIR)
  const content = loadContent()
  const app = await buildApp({ db, content, config, clock: () => new Date(), random: secureRandom })
  if (applied.length > 0) app.log.info({ migrations: applied.map((item) => item.file) }, 'migrations applied')

  let closing = false
  const shutdown = async (signal: string): Promise<void> => {
    if (closing) return
    closing = true
    app.log.info({ signal }, 'shutting down')
    await app.close()
    await db.close()
    process.exit(0)
  }
  process.once('SIGTERM', () => void shutdown('SIGTERM'))
  process.once('SIGINT', () => void shutdown('SIGINT'))

  await app.listen({ host: '0.0.0.0', port: config.port })
  await app.startMaintenance()
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
