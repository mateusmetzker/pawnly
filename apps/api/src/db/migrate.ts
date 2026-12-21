import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Db } from './db'

/** As migrações do repositório: `apps/api/migrations/`. */
export const MIGRATIONS_DIR = fileURLToPath(new URL('../../migrations', import.meta.url))

export interface Migration {
  version: number
  name: string
  file: string
}

const FILE = /^(\d{4})_([a-z0-9_]+)\.sql$/

/** Chave da trava de sessão que impede duas migrações ao mesmo tempo ("pawnly" em bytes). */
const LOCK_KEY = 0x7061776e

/**
 * Lê as migrações de `dir`: arquivos `NNNN_nome.sql`. Outro `.sql` é erro (um
 * nome fora do padrão ficaria de fora sem aviso), e número repetido também.
 */
export function listMigrations(dir: string): Migration[] {
  const found: Migration[] = []
  for (const file of readdirSync(dir).sort()) {
    if (!file.endsWith('.sql')) continue
    const match = FILE.exec(file)
    if (!match) throw new Error(`migração com nome fora do padrão NNNN_nome.sql: ${file}`)
    const version = Number(match[1])
    const same = found.find((item) => item.version === version)
    if (same) throw new Error(`número de migração repetido: ${same.file} e ${file}`)
    found.push({ version, name: match[2] as string, file })
  }
  return found.sort((a, b) => a.version - b.version)
}

/**
 * Aplica as migrações que faltam, em ordem, um arquivo por transação, e
 * registra cada uma em `schema_migrations`. Devolve as que aplicou agora.
 *
 * O arquivo não leva `BEGIN` nem `COMMIT`: se um comando falha, o arquivo
 * inteiro é desfeito, as anteriores ficam e o erro sobe. Uma trava de sessão
 * (`pg_advisory_lock`) segura a segunda api que subir ao mesmo tempo.
 */
export async function migrate(db: Db, dir: string): Promise<Migration[]> {
  const migrations = listMigrations(dir)
  return db.session(async (conn) => {
    await conn.query('SELECT pg_advisory_lock($1)', [LOCK_KEY])
    try {
      await conn.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
        version int PRIMARY KEY,
        name text NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      )`)
      const { rows } = await conn.query<{ version: number; name: string }>(
        'SELECT version, name FROM schema_migrations',
      )
      const applied = new Map(rows.map((row) => [row.version, row.name]))
      const done: Migration[] = []
      for (const migration of migrations) {
        const appliedName = applied.get(migration.version)
        if (appliedName !== undefined) {
          if (appliedName !== migration.name) {
            throw new Error(
              `migração ${migration.file}: o número já foi aplicado com outro nome (${appliedName}). Cada slice usa a sua faixa.`,
            )
          }
          continue
        }
        const sql = readFileSync(join(dir, migration.file), 'utf8')
        await conn.transaction(async (tx) => {
          await tx.exec(sql)
          await tx.query('INSERT INTO schema_migrations (version, name) VALUES ($1, $2)', [
            migration.version,
            migration.name,
          ])
        })
        done.push(migration)
      }
      return done
    } finally {
      await conn.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]).catch(() => {})
    }
  })
}
