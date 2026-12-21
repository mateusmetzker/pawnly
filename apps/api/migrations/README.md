# Migrações

SQL puro, um arquivo por mudança, com o nome `NNNN_nome.sql` (quatro dígitos, depois letras minúsculas, números e `_`). O migrador (`src/db/migrate.ts`) aplica em ordem de número, um arquivo por transação, e registra cada um em `schema_migrations`. Ele roda no boot da api e em todo teste de api (PGlite).

## Faixas

Cada slice usa só a sua faixa, para dois slices em paralelo nunca escolherem o mesmo número.

| Faixa | Para quê |
| --- | --- |
| 0001-0099 | Infra |
| 0100-0199 | Contas e sessões |
| 0200-0299 | Sync e partida |
| 0300 em diante | Livres |

## Regras

- O arquivo não leva `BEGIN` nem `COMMIT`: o migrador já abre a transação.
- Arquivo aplicado não muda mais. Correção é arquivo novo.
- Número repetido ou nome fora do padrão para o boot com erro.
- Só SQL que existe no Postgres 17. Os testes rodam em PGlite, que embute uma versão mais nova e aceitaria função que a produção não tem.
- Parâmetro `jsonb` no código vai sempre com `JSON.stringify`.

O S1 não cria tabela: `schema_migrations` é do próprio migrador.
