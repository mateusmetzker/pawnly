#!/usr/bin/env bash
# Stack no ar no Docker desta VPS (projeto `pawnly-live`).
#
#   scripts/live-up.sh            # constrói, sobe e confere
#   scripts/live-up.sh --check    # só confere `/` e `/v1/health`
#   scripts/live-up.sh --down     # derruba os containers; o banco (volume) fica
#   scripts/live-up.sh --down -v  # derruba e apaga o banco
#
# Publica a web só em 127.0.0.1:8480 e em ${LIVE_TAILSCALE_IP:-192.0.2.10}:8480.
# Sem GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET (no ambiente ou no `.env`), o botão do Google não aparece.
# Precisa do Docker: rode fora do sandbox dos agentes.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$ROOT"

export COMPOSE_PROJECT_NAME="pawnly-live"
# A pasta do APK precisa existir antes: criada pelo Docker, ela nasceria do root.
mkdir -p "${PAWNLY_APK_DIR:-$HOME/.local/share/pawnly/apk}"
PORT=8480
TAILSCALE_IP="${LIVE_TAILSCALE_IP:-192.0.2.10}"
COMPOSE=(docker compose --project-directory "$ROOT" -f "$ROOT/compose.yaml" -f "$ROOT/compose.live.yaml")

check_one() {
  local base="$1" body
  if ! body="$(curl -fsS --max-time 15 "$base/")"; then
    echo "live-up: FALHOU $base/ (sem resposta)" >&2
    return 1
  fi
  if ! grep -q 'id="root"' <<<"$body"; then
    echo "live-up: FALHOU $base/ (não é a página do app)" >&2
    return 1
  fi
  if ! body="$(curl -fsS --max-time 15 "$base/v1/health")"; then
    echo "live-up: FALHOU $base/v1/health (sem resposta)" >&2
    return 1
  fi
  if ! grep -q '"status":"ok"' <<<"$body" || ! grep -q '"db":"ok"' <<<"$body"; then
    echo "live-up: FALHOU $base/v1/health: $body" >&2
    return 1
  fi
  echo "live-up: ok $base ($body)"
}

check() {
  local failed=0
  check_one "http://127.0.0.1:$PORT" || failed=1
  check_one "http://$TAILSCALE_IP:$PORT" || failed=1
  return "$failed"
}

case "${1:-}" in
  --check)
    check
    ;;
  --down)
    shift
    "${COMPOSE[@]}" down --remove-orphans "$@"
    ;;
  "")
    # Sem o áudio de todas as falas das aulas de abertura a entrega não sai.
    node --import tsx packages/content/scripts/gerar-voz.ts --conferir
    "${COMPOSE[@]}" build
    "${COMPOSE[@]}" up -d --wait --wait-timeout "${LIVE_WAIT_TIMEOUT:-420}"
    check
    echo "live-up: no ar em http://127.0.0.1:$PORT e http://$TAILSCALE_IP:$PORT"
    ;;
  *)
    echo "uso: scripts/live-up.sh [--check | --down [-v]]" >&2
    exit 2
    ;;
esac
