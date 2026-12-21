import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { type Db, dbErrorInfo, isUniqueViolation, pgliteDb } from './index'

// O contrato do `Db` (AD-004), provado no PGlite. O mesmo SQL roda no Postgres 17 em todo e2e.
describe('Db sobre o PGlite', () => {
  let db: Db

  beforeAll(async () => {
    db = pgliteDb()
    await db.exec(`
      CREATE TABLE contas (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text NOT NULL, criada_em timestamptz NOT NULL DEFAULT now());
      CREATE UNIQUE INDEX contas_email_uq ON contas (email);
      CREATE TABLE atividades (
        conta uuid NOT NULL REFERENCES contas (id) ON DELETE CASCADE,
        id uuid NOT NULL,
        payload jsonb NOT NULL,
        dia date NOT NULL,
        quando timestamptz NOT NULL,
        seq bigint GENERATED ALWAYS AS IDENTITY,
        CONSTRAINT atividades_pk PRIMARY KEY (conta, id)
      );
    `)
  })

  afterAll(async () => {
    await db.close()
  })

  async function novaConta(email: string): Promise<string> {
    const { rows } = await db.query<{ id: string }>('INSERT INTO contas (email) VALUES ($1) RETURNING id', [email])
    return (rows[0] as { id: string }).id
  }

  it('API-01 exec roda vários comandos de uma vez, e query devolve as linhas com os tipos do JavaScript', async () => {
    const conta = await novaConta('tipos@pawnly.test')
    const quando = new Date('2026-12-20T23:30:00.123Z')
    await db.query('INSERT INTO atividades (conta, id, payload, dia, quando) VALUES ($1, $2, $3, $4, $5)', [
      conta,
      '00000000-0000-4000-8000-000000000001',
      JSON.stringify({ lessonId: 'o-cavalo', passos: [0, 1, 2] }),
      '2026-12-20',
      quando,
    ])

    const { rows, rowCount } = await db.query<{
      total: unknown
      seq: unknown
      dia: unknown
      quando: unknown
      payload: unknown
    }>(
      'SELECT (SELECT count(*) FROM atividades WHERE conta = $1) AS total, seq, dia, quando, payload FROM atividades WHERE conta = $1',
      [conta],
    )

    expect(rowCount).toBe(1)
    const row = rows[0] as (typeof rows)[number]
    // count(*) e bigint são int8: voltam number, nunca texto nem bigint.
    expect(row.total).toBe(1)
    expect(typeof row.seq).toBe('number')
    // O dia da atividade é texto: não passa por Date nem muda com o fuso do servidor.
    expect(row.dia).toBe('2026-12-20')
    expect(row.quando).toBeInstanceOf(Date)
    expect((row.quando as Date).toISOString()).toBe('2026-12-20T23:30:00.123Z')
    expect(row.payload).toEqual({ lessonId: 'o-cavalo', passos: [0, 1, 2] })
  })

  it('API-01 gravar a mesma chave duas vezes com ON CONFLICT DO NOTHING deixa uma linha só', async () => {
    const conta = await novaConta('idempotente@pawnly.test')
    const insert =
      'INSERT INTO atividades (conta, id, payload, dia, quando) VALUES ($1, $2, $3, $4, now()) ON CONFLICT (conta, id) DO NOTHING'
    const params = [conta, '00000000-0000-4000-8000-000000000002', JSON.stringify({ n: 1 }), '2026-12-20']

    const primeira = await db.query(insert, params)
    const segunda = await db.query(insert, params)

    expect(primeira.rowCount).toBe(1)
    expect(segunda.rowCount).toBe(0)
    const { rows } = await db.query<{ total: number }>('SELECT count(*) AS total FROM atividades WHERE conta = $1', [
      conta,
    ])
    expect(rows[0]?.total).toBe(1)
  })

  it('API-01 a transação confirma tudo quando termina', async () => {
    const id = await db.transaction(async (tx) => {
      const { rows } = await tx.query<{ id: string }>('INSERT INTO contas (email) VALUES ($1) RETURNING id', [
        'tx-ok@pawnly.test',
      ])
      const conta = (rows[0] as { id: string }).id
      await tx.query('INSERT INTO atividades (conta, id, payload, dia, quando) VALUES ($1, $2, $3, $4, now())', [
        conta,
        '00000000-0000-4000-8000-000000000003',
        JSON.stringify({}),
        '2026-12-20',
      ])
      return conta
    })

    const { rows } = await db.query<{ total: number }>('SELECT count(*) AS total FROM atividades WHERE conta = $1', [
      id,
    ])
    expect(rows[0]?.total).toBe(1)
  })

  it('API-01 a transação desfaz tudo quando a função lança, e o erro sobe', async () => {
    await expect(
      db.transaction(async (tx) => {
        await tx.query('INSERT INTO contas (email) VALUES ($1)', ['tx-desfaz@pawnly.test'])
        throw new Error('falhou no meio')
      }),
    ).rejects.toThrow('falhou no meio')

    const { rows } = await db.query<{ total: number }>('SELECT count(*) AS total FROM contas WHERE email = $1', [
      'tx-desfaz@pawnly.test',
    ])
    expect(rows[0]?.total).toBe(0)
  })

  it('API-01 a transação aninhada desfaz só a parte dela e a de fora segue', async () => {
    await db.transaction(async (tx) => {
      await tx.query('INSERT INTO contas (email) VALUES ($1)', ['fora@pawnly.test'])
      await expect(
        tx.transaction(async (inner) => {
          await inner.query('INSERT INTO contas (email) VALUES ($1)', ['dentro@pawnly.test'])
          throw new Error('só a de dentro')
        }),
      ).rejects.toThrow('só a de dentro')
      await tx.query('INSERT INTO contas (email) VALUES ($1)', ['depois@pawnly.test'])
    })

    const { rows } = await db.query<{ email: string }>(
      "SELECT email FROM contas WHERE email IN ('fora@pawnly.test', 'dentro@pawnly.test', 'depois@pawnly.test') ORDER BY email",
    )
    expect(rows.map((row) => row.email)).toEqual(['depois@pawnly.test', 'fora@pawnly.test'])
  })

  it('API-01 o erro de chave repetida expõe o código 23505 e o nome da constraint', async () => {
    await novaConta('unica@pawnly.test')

    const error = await db.query('INSERT INTO contas (email) VALUES ($1)', ['unica@pawnly.test']).then(
      () => null,
      (reason: unknown) => reason,
    )

    expect(dbErrorInfo(error)).toEqual({ code: '23505', constraint: 'contas_email_uq' })
    expect(isUniqueViolation(error)).toBe(true)
    expect(isUniqueViolation(error, 'contas_email_uq')).toBe(true)
    expect(isUniqueViolation(error, 'outra_constraint')).toBe(false)
    expect(isUniqueViolation(new Error('qualquer outro erro'))).toBe(false)
  })

  it('API-01 apagar a conta leva junto as linhas dela (cascata)', async () => {
    const conta = await novaConta('apagar@pawnly.test')
    await db.query('INSERT INTO atividades (conta, id, payload, dia, quando) VALUES ($1, $2, $3, $4, now())', [
      conta,
      '00000000-0000-4000-8000-000000000004',
      JSON.stringify({}),
      '2026-12-20',
    ])

    const apagada = await db.query('DELETE FROM contas WHERE id = $1', [conta])

    expect(apagada.rowCount).toBe(1)
    const { rows } = await db.query<{ total: number }>('SELECT count(*) AS total FROM atividades WHERE conta = $1', [
      conta,
    ])
    expect(rows[0]?.total).toBe(0)
  })

  it('API-01 session entrega uma conexão que consulta e abre transação', async () => {
    const total = await db.session(async (conn) => {
      await conn.query('SELECT pg_advisory_lock($1)', [4242])
      try {
        await conn.transaction(async (tx) => {
          await tx.query('INSERT INTO contas (email) VALUES ($1)', ['sessao@pawnly.test'])
        })
        const { rows } = await conn.query<{ total: number }>('SELECT count(*) AS total FROM contas WHERE email = $1', [
          'sessao@pawnly.test',
        ])
        return rows[0]?.total
      } finally {
        await conn.query('SELECT pg_advisory_unlock($1)', [4242])
      }
    })

    expect(total).toBe(1)
  })
})
