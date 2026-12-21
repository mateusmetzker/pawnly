-- Bloqueio de tentativas de login (AUTH-07). `key_hash` é o SHA-256 de
-- e-mail em minúsculas + '\n' + IP: nem o e-mail nem o IP ficam guardados.
CREATE TABLE login_throttle (
  key_hash text PRIMARY KEY,
  failures timestamptz[] NOT NULL DEFAULT '{}',
  blocked_until timestamptz,
  updated_at timestamptz NOT NULL
);
CREATE INDEX login_throttle_updated_at_idx ON login_throttle (updated_at);
