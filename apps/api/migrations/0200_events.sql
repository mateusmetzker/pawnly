-- Log de eventos de progresso da conta. A chave (user_id, id) é a idempotência
-- do sync (PRG-06): o mesmo evento enviado duas vezes entra uma vez.
-- `local_date` é o dia que o aparelho gravou; o servidor nunca o recalcula.
CREATE TABLE events (
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  id uuid NOT NULL,
  kind text NOT NULL,
  payload jsonb NOT NULL,
  occurred_at timestamptz NOT NULL,
  local_date date NOT NULL,
  tz text NOT NULL,
  received_at timestamptz NOT NULL,
  seq bigint GENERATED ALWAYS AS IDENTITY,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX events_user_order_idx ON events (user_id, occurred_at, id);
