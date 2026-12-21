#!/usr/bin/env bash
# Roda o e2e (Playwright) no Docker, contra a stack inteira: db, api, web e o provedor OIDC falso.
#
#   scripts/e2e-docker.sh                          # tudo
#   scripts/e2e-docker.sh e2e/specs/s01-*.spec.ts  # só as specs de um slice
#   scripts/e2e-docker.sh --project=desktop-claro -g "LES-03"
#
# Os argumentos vão para `playwright test`. Não publica porta e usa um projeto do Compose
# por caminho de repositório, então vários worktrees rodam ao mesmo tempo. Derruba tudo
# no fim, com os volumes, e sai com o código do Playwright.
#
# Precisa do Docker: de dentro do sandbox dos agentes o socket é negado, rode fora dele.
# E2E_KEEP=1 deixa a stack no ar ao terminar, para investigar (derrube depois com o comando que o script imprime).
set -euo pipefail

CALLER_DIR="$PWD"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$ROOT"

HASH="$(printf '%s' "$ROOT" | sha1sum | cut -c1-10)"
export COMPOSE_PROJECT_NAME="pawnly-e2e-$HASH"
export E2E_UID="${E2E_UID:-$(id -u)}"
export E2E_GID="${E2E_GID:-$(id -g)}"
COMPOSE=(docker compose --project-directory "$ROOT" -f "$ROOT/compose.yaml" -f "$ROOT/docker/compose.e2e.yaml")

if [ ! -x "$ROOT/node_modules/.bin/playwright" ]; then
  echo "e2e-docker: falta o node_modules do host (o container usa o do repositório). Rode 'npm ci' na raiz." >&2
  exit 2
fi

# Caminho de spec passado da raiz (ou de onde o script foi chamado), com ou sem glob, vira o
# caminho dentro do container. O Playwright lê o filtro como expressão regular, então um glob
# que o shell não expandiu não acharia nada.
ARGS=()
for arg in "$@"; do
  matched=0
  case "$arg" in
    -*) ;;
    *)
      for base in "$CALLER_DIR" "$ROOT" "$ROOT/e2e"; do
        # Sem aspas de propósito: é aqui que o glob expande.
        # shellcheck disable=SC2206
        case "$arg" in
          /*) candidates=($arg) ;;
          *) candidates=("$base"/$arg) ;;
        esac
        for file in "${candidates[@]}"; do
          [ -f "$file" ] || continue
          rel="$(realpath --relative-to="$ROOT" "$file")"
          case "$rel" in
            e2e/*) ARGS+=("/work/$rel"); matched=1 ;;
          esac
        done
        [ "$matched" = 1 ] && break
      done
      ;;
  esac
  [ "$matched" = 1 ] || ARGS+=("$arg")
done

# Uma execução por vez no mesmo worktree: o projeto do Compose é o mesmo.
LOCK="${TMPDIR:-/tmp}/$COMPOSE_PROJECT_NAME.lock"
exec 9>"$LOCK"
if ! flock -n 9; then
  echo "e2e-docker: outra execução do e2e está em andamento neste repositório; esperando." >&2
  flock 9
fi

cleanup() {
  if [ "${E2E_KEEP:-0}" = 1 ]; then
    echo "e2e-docker: stack mantida. Para derrubar: COMPOSE_PROJECT_NAME=$COMPOSE_PROJECT_NAME ${COMPOSE[*]} --profile e2e down -v --remove-orphans" >&2
    return
  fi
  "${COMPOSE[@]}" --profile e2e down -v --remove-orphans >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "e2e-docker: projeto $COMPOSE_PROJECT_NAME"
"${COMPOSE[@]}" build
if ! "${COMPOSE[@]}" up -d --wait --wait-timeout "${E2E_WAIT_TIMEOUT:-420}" db api web mock-oidc; then
  echo "e2e-docker: a stack não ficou saudável. Últimas linhas dos serviços:" >&2
  "${COMPOSE[@]}" ps -a >&2 || true
  "${COMPOSE[@]}" logs --tail 60 db api web >&2 || true
  exit 3
fi

TTY=()
[ -t 0 ] && [ -t 1 ] || TTY=(-T)

set +e
"${COMPOSE[@]}" --profile e2e run --rm "${TTY[@]}" e2e bash support/run-suite.sh "${ARGS[@]}"
STATUS=$?
set -e

if [ "$STATUS" -ne 0 ]; then
  echo "e2e-docker: o Playwright saiu com $STATUS. Últimas linhas da api:" >&2
  "${COMPOSE[@]}" logs --tail 40 api >&2 || true
fi
exit "$STATUS"
