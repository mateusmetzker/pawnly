/**
 * Acesso ao banco (AD-004): uma interface mínima com duas implementações,
 * `pg` em produção (`pgDb`) e PGlite nos testes (`pgliteDb`).
 *
 * O que as duas implementações devolvem igual:
 * - `int8` e `count(*)` voltam `number`;
 * - `date` volta texto `YYYY-MM-DD` (nunca `Date`, que mudaria com o fuso);
 * - `timestamptz` volta `Date`; `jsonb` volta o valor já lido; `numeric` volta texto;
 * - o erro do banco expõe `code` (SQLSTATE) e `constraint` (ver `dbErrorInfo`).
 *
 * Regras de uso:
 * - `query` roda UM comando. Vários comandos de uma vez só por `exec` (migração).
 * - Parâmetro `jsonb` vai sempre com `JSON.stringify(valor)`: o `pg` transforma
 *   array JS em array do Postgres e quebra.
 * - Dentro de `transaction(fn)` e de `session(fn)` use só o `Db` que `fn`
 *   recebe. Usar o de fora trava o PGlite, que tem uma conexão só.
 */
export interface QueryResult<T> {
  rows: T[]
  /** Linhas devolvidas ou, em comando sem `RETURNING`, linhas afetadas. */
  rowCount: number
}

export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: readonly unknown[]): Promise<QueryResult<T>>
  /** Roda um texto SQL com vários comandos, sem parâmetros. */
  exec(sql: string): Promise<void>
  /** Roda `fn` numa transação: confirma se `fn` resolve, desfaz se `fn` lança. Aninhada, vira savepoint. */
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>
  /** Prende uma conexão para `fn`, sem abrir transação (trava de sessão, por exemplo). */
  session<T>(fn: (conn: Db) => Promise<T>): Promise<T>
  close(): Promise<void>
}

/** O que um driver precisa saber fazer numa conexão já escolhida. */
export interface Runner {
  query<T>(sql: string, params: readonly unknown[]): Promise<QueryResult<T>>
  exec(sql: string): Promise<void>
}

let savepointSeq = 0

/**
 * Um `Db` preso a uma conexão. Fora de transação (`depth` 0), `transaction`
 * abre uma com BEGIN/COMMIT; dentro, usa savepoint.
 */
export function connectionDb(runner: Runner, depth = 0): Db {
  return {
    query: (sql, params = []) => runner.query(sql, params),
    exec: (sql) => runner.exec(sql),
    async transaction(fn) {
      if (depth === 0) {
        await runner.exec('BEGIN')
        try {
          const out = await fn(connectionDb(runner, 1))
          await runner.exec('COMMIT')
          return out
        } catch (error) {
          await runner.exec('ROLLBACK').catch(() => {})
          throw error
        }
      }
      const name = `sp_${++savepointSeq}`
      await runner.exec(`SAVEPOINT ${name}`)
      try {
        const out = await fn(connectionDb(runner, depth + 1))
        await runner.exec(`RELEASE SAVEPOINT ${name}`)
        return out
      } catch (error) {
        await runner.exec(`ROLLBACK TO SAVEPOINT ${name}`).catch(() => {})
        throw error
      }
    },
    session(fn) {
      return fn(connectionDb(runner, depth))
    },
    // A conexão é de quem a abriu: só o `Db` raiz fecha.
    async close() {},
  }
}

export interface DbErrorInfo {
  /** SQLSTATE, ex.: `23505` (violação de único). */
  code?: string
  /** Nome da constraint violada, quando o banco diz. */
  constraint?: string
}

/** Lê `code` e `constraint` de um erro do banco. As classes diferem entre `pg` e PGlite; os campos não. */
export function dbErrorInfo(error: unknown): DbErrorInfo {
  if (typeof error !== 'object' || error === null) return {}
  const { code, constraint } = error as { code?: unknown; constraint?: unknown }
  const info: DbErrorInfo = {}
  if (typeof code === 'string') info.code = code
  if (typeof constraint === 'string') info.constraint = constraint
  return info
}

export const UNIQUE_VIOLATION = '23505'

/** Diz se o erro é violação de único (da constraint dada, se vier). */
export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  const info = dbErrorInfo(error)
  return info.code === UNIQUE_VIOLATION && (constraint === undefined || info.constraint === constraint)
}
