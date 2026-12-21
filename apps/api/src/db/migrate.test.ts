import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { type Db, MIGRATIONS_DIR, migrate, pgliteDb } from './index'

describe('migrador', () => {
  let db: Db
  let dir: string

  beforeAll(() => {
    db = pgliteDb()
  })

  afterAll(async () => {
    await db.close()
  })

  beforeEach(async () => {
    // Banco vazio a cada teste.
    await db.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public;')
    dir = mkdtempSync(join(tmpdir(), 'pawnly-migrations-'))
  })

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  function arquivo(name: string, sql: string): void {
    writeFileSync(join(dir, name), sql)
  }

  async function registradas(): Promise<{ version: number; name: string }[]> {
    const { rows } = await db.query<{ version: number; name: string }>(
      'SELECT version, name FROM schema_migrations ORDER BY version',
    )
    return rows
  }

  async function tabelaExiste(name: string): Promise<boolean> {
    const { rows } = await db.query<{ existe: boolean }>('SELECT to_regclass($1) IS NOT NULL AS existe', [
      `public.${name}`,
    ])
    return rows[0]?.existe === true
  }

  it('API-01 aplica os arquivos em ordem de número e registra cada um em schema_migrations', async () => {
    // A 0200 depende da 0100: só funciona se a ordem for a do número, não a do nome nem a de criação.
    arquivo('0200_segunda.sql', 'ALTER TABLE primeira ADD COLUMN nota text; CREATE TABLE segunda (id int PRIMARY KEY);')
    arquivo('0100_primeira.sql', 'CREATE TABLE primeira (id int PRIMARY KEY);')

    const aplicadas = await migrate(db, dir)

    expect(aplicadas.map((item) => item.file)).toEqual(['0100_primeira.sql', '0200_segunda.sql'])
    expect(await registradas()).toEqual([
      { version: 100, name: 'primeira' },
      { version: 200, name: 'segunda' },
    ])
    const { rows } = await db.query<{ applied_at: unknown }>('SELECT applied_at FROM schema_migrations')
    for (const row of rows) expect(row.applied_at).toBeInstanceOf(Date)
    await db.query('INSERT INTO primeira (id, nota) VALUES (1, $1)', ['a coluna da segunda migração existe'])
  })

  it('API-01 rodar de novo não reaplica nada, e um arquivo novo entra sozinho', async () => {
    arquivo('0001_base.sql', 'CREATE TABLE base (id int PRIMARY KEY); INSERT INTO base VALUES (1);')
    await migrate(db, dir)

    expect(await migrate(db, dir)).toEqual([])
    const { rows } = await db.query<{ total: number }>('SELECT count(*) AS total FROM base')
    expect(rows[0]?.total).toBe(1)

    arquivo('0002_extra.sql', 'CREATE TABLE extra (id int PRIMARY KEY);')
    const depois = await migrate(db, dir)
    expect(depois.map((item) => item.file)).toEqual(['0002_extra.sql'])
    expect(await registradas()).toEqual([
      { version: 1, name: 'base' },
      { version: 2, name: 'extra' },
    ])
  })

  it('API-01 arquivo que falha é desfeito inteiro, os anteriores ficam e o erro sobe', async () => {
    arquivo('0001_boa.sql', 'CREATE TABLE boa (id int PRIMARY KEY);')
    arquivo('0002_quebrada.sql', 'CREATE TABLE meio (id int PRIMARY KEY); INSERT INTO nao_existe VALUES (1);')
    arquivo('0003_depois.sql', 'CREATE TABLE depois (id int PRIMARY KEY);')

    await expect(migrate(db, dir)).rejects.toMatchObject({ code: '42P01' })

    expect(await registradas()).toEqual([{ version: 1, name: 'boa' }])
    expect(await tabelaExiste('boa')).toBe(true)
    // A tabela criada antes do comando que falhou não fica: um arquivo é uma transação.
    expect(await tabelaExiste('meio')).toBe(false)
    expect(await tabelaExiste('depois')).toBe(false)

    // Corrigido o arquivo, a migração continua de onde parou.
    arquivo('0002_quebrada.sql', 'CREATE TABLE meio (id int PRIMARY KEY);')
    const retomada = await migrate(db, dir)
    expect(retomada.map((item) => item.version)).toEqual([2, 3])
  })

  it('API-01 número repetido em dois arquivos para a migração antes de aplicar qualquer um', async () => {
    arquivo('0100_contas.sql', 'CREATE TABLE contas (id int PRIMARY KEY);')
    arquivo('0100_sessoes.sql', 'CREATE TABLE sessoes (id int PRIMARY KEY);')

    await expect(migrate(db, dir)).rejects.toThrow(/0100_contas\.sql.*0100_sessoes\.sql/)

    expect(await tabelaExiste('contas')).toBe(false)
    expect(await tabelaExiste('sessoes')).toBe(false)
  })

  it('API-01 arquivo .sql com nome fora do padrão é erro, e arquivo que não é .sql é ignorado', async () => {
    arquivo('README.md', '# não é migração')
    arquivo('0001_base.sql', 'CREATE TABLE base (id int PRIMARY KEY);')
    expect((await migrate(db, dir)).map((item) => item.file)).toEqual(['0001_base.sql'])

    arquivo('2_sem_zeros.sql', 'CREATE TABLE esquecida (id int PRIMARY KEY);')
    await expect(migrate(db, dir)).rejects.toThrow(/2_sem_zeros\.sql/)
    expect(await tabelaExiste('esquecida')).toBe(false)
  })

  it('API-01 número já aplicado com outro nome é erro: dois slices escolheram o mesmo número', async () => {
    arquivo('0300_placar.sql', 'CREATE TABLE placar (id int PRIMARY KEY);')
    await migrate(db, dir)
    rmSync(join(dir, '0300_placar.sql'))
    arquivo('0300_torneio.sql', 'CREATE TABLE torneio (id int PRIMARY KEY);')

    await expect(migrate(db, dir)).rejects.toThrow(/0300_torneio\.sql.*placar/)
    expect(await tabelaExiste('torneio')).toBe(false)
  })

  it('API-01 as migrações do repositório aplicam num banco vazio e não reaplicam', async () => {
    await migrate(db, MIGRATIONS_DIR)

    expect(await tabelaExiste('schema_migrations')).toBe(true)
    expect(await migrate(db, MIGRATIONS_DIR)).toEqual([])
  })
})
