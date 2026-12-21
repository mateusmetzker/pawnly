-- Login com o Google (OIDC, authorization code + PKCE).
-- `oauth_tx`: a transação aberta em /v1/auth/google/start, por 10 minutos.
CREATE TABLE oauth_tx (
  state_hash text PRIMARY KEY,
  nonce text NOT NULL,
  code_verifier text NOT NULL,
  age13 boolean NOT NULL,
  return_to text NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX oauth_tx_expires_at_idx ON oauth_tx (expires_at);

-- `oauth_handoff`: o código de uso único que a página troca pela sessão, por 60 segundos.
CREATE TABLE oauth_handoff (
  code_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created boolean NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX oauth_handoff_expires_at_idx ON oauth_handoff (expires_at);
