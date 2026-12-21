import pg from 'pg'
import { connectionDb, type Db, type QueryResult, type Runner } from './db'

const INT8 = 20
const DATE = 1082

/** Os mesmos tipos JS do PGlite: `int8` como number e `date` como texto. */
const types = {
  getTypeParser(oid: number, format?: 'text' | 'binary') {
    if (format !== 'binary') {
      if (oid === INT8) return (value: string) => Number(value)
      if (oid === DATE) return (value: string) => value
    }
    return pg.types.getTypeParser(oid, format as 'text')
  },
}

interface Queryable {
  query(sql: string, params?: unknown[]): Promise<pg.QueryResult | pg.QueryResult[]>
}

function runnerOf(target: Queryable): Runner {
  return {
    async query<T>(sql: string, params: readonly unknown[]): Promise<QueryResult<T>> {
      const result = (await target.query(sql, [...params])) as pg.QueryResult
      return { rows: result.rows as T[], rowCount: result.rowCount ?? result.rows.length }
    },
    async exec(sql: string): Promise<void> {
      // Sem parâmetros o `pg` usa o protocolo simples, que aceita vários comandos.
      await target.query(sql)
    },
  }
}

/** `Db` sobre um pool do `pg`. Cada `transaction` e cada `session` usa uma conexão só sua. */
export function pgDb(url: string, options: { max?: number } = {}): Db {
  const pool = new pg.Pool({ connectionString: url, max: options.max ?? 10, types })
  // Erro em conexão parada não derruba o processo: o pool descarta a conexão.
  pool.on('error', () => {})
  const root = runnerOf(pool)

  async function withClient<T>(fn: (conn: Db) => Promise<T>): Promise<T> {
    const client = await pool.connect()
    // Conexão que cai enquanto está em uso emite `error`; sem ouvinte isso derrubaria o processo.
    let broken = false
    const onError = (): void => {
      broken = true
    }
    client.on('error', onError)
    try {
      return await fn(connectionDb(runnerOf(client)))
    } finally {
      client.off('error', onError)
      // Conexão quebrada não volta para o pool.
      client.release(broken)
    }
  }

  return {
    query: (sql, params = []) => root.query(sql, params),
    exec: (sql) => root.exec(sql),
    transaction: (fn) => withClient((conn) => conn.transaction(fn)),
    session: (fn) => withClient(fn),
    close: () => pool.end(),
  }
}
