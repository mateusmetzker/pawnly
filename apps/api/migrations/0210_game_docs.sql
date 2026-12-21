-- A partida em andamento da conta, como documento: a cópia mais nova vence (DA-22).
CREATE TABLE game_docs (
  user_id uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  doc jsonb NOT NULL,
  updated_at timestamptz NOT NULL
);
