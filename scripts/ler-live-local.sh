# Lê `live.local`, na raiz, e exporta cada NOME=valor que ainda não veio do ambiente.
# Carregado com `.` por live-up.sh e mobile.sh, com ROOT definido. O valor é literal: sem aspas,
# sem `~` e sem `$VAR`, para o mesmo arquivo servir ao `docker compose --env-file`.
# shellcheck shell=bash
if [ -f "$ROOT/live.local" ]; then
  while IFS='=' read -r nome valor || [ -n "$nome" ]; do
    [[ "$nome" =~ ^[A-Z][A-Z0-9_]*$ ]] || continue
    [ -n "${!nome:-}" ] || export "$nome=$valor"
  done <"$ROOT/live.local"
  unset nome valor
fi
