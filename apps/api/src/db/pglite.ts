import { PGlite, types } from '@electric-sql/pglite'
import { connectionDb, type Db, type QueryResult, type Runner } from './db'

interface LiteTarget {
  query<T>(sql: string, params?: unknown[]): Promise<{ rows: T[]; affectedRows?: number }>
  exec(sql: string): Promise<unknown>
}

function runnerOf(target: LiteTarget): Runner {
  return {
    async query<T>(sql: string, params: readonly unknown[]): Promise<QueryResult<T>> {
      const result = await target.query<T>(sql, [...params])
      return { rows: result.rows, rowCount: result.rows.length || result.affectedRows || 0 }
    },
    async exec(sql: string): Promise<void> {
      await target.exec(sql)
    },
  }
}

/**
 * `Db` sobre o PGlite em memória, para os testes de api. Uma instância tem uma
 * conexão só: `session` devolve ela mesma, as consultas correm uma por vez e
 * uma transação segura as outras até terminar. Leva de 2 a 4 s para subir;
 * use uma instância por arquivo de teste.
 */
export function pgliteDb(): Db {
  const lite = new PGlite({
    parsers: {
      [types.INT8]: (value: string) => Number(value),
      [types.DATE]: (value: string) => value,
    },
  })
  const root = runnerOf(lite)
  const db: Db = {
    query: (sql, params = []) => root.query(sql, params),
    exec: (sql) => root.exec(sql),
    // A transação do PGlite segura a fila inteira: duas transações nunca se misturam na conexão única.
    transaction: (fn) => lite.transaction((tx) => fn(connectionDb(runnerOf(tx), 1))) as Promise<never>,
    session: (fn) => fn(db),
    close: () => lite.close(),
  }
  return db
}
