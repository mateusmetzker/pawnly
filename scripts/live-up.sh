#!/usr/bin/env bash
# Stack no ar no Easypanel desta VPS (projeto `exemplo`: pawnly-db, pawnly-api, pawnly-web).
#
#   scripts/live-up.sh            # constrói, publica a api e a web e confere
#   scripts/live-up.sh --check    # só confere `/` e `/v1/health`
#
# A web atende em http://192.0.2.10:8480 (o app instalado usa este endereço) e em
# http://pawnly.example.lan. A porta 8480 fica em todas as interfaces: quem fecha a
# pública é o firewall. O banco (volume do pawnly-db) não é tocado na publicação.
# Os serviços são criados e atualizados por publicar.py do scripts-do-servidor
# (ou PAWNLY_EASYPANEL). Precisa do Docker: rode fora do sandbox dos agentes.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$ROOT"

# Projeto do Compose usado só para construir as imagens: nada sobe por ele.
export COMPOSE_PROJECT_NAME="pawnly-build"
# A pasta do APK precisa existir antes: criada pelo Docker, ela nasceria do root.
mkdir -p "${PAWNLY_APK_DIR:-$HOME/.local/share/pawnly/apk}"
PORT=8480
TAILSCALE_IP="${LIVE_TAILSCALE_IP:-192.0.2.10}"
COMPOSE=(docker compose --project-directory "$ROOT" -f "$ROOT/compose.yaml")
EASYPANEL="${PAWNLY_EASYPANEL:-$HOME/code/scripts-do-servidor/publicar.py}"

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
  "")
    # Sem o áudio de todas as falas das aulas de abertura a entrega não sai.
    node --import tsx packages/content/scripts/gerar-voz.ts --conferir
    "${COMPOSE[@]}" build
    TAG="$(sed -n 's/^version: *\([0-9.]*\).*/\1/p' apps/mobile/pubspec.yaml)-$(git rev-parse --short HEAD)"
    # Com mudança sem commit, a tag leva a hora para não repetir a de outro conteúdo.
    [ -z "$(git status --porcelain -- apps packages docker)" ] || TAG="$TAG-$(date +%Y%m%d%H%M%S)"
    for servico in api web; do
      docker tag "pawnly-build-$servico" "local/pawnly-$servico:$TAG"
    done
    python3 "$EASYPANEL" implantar "$TAG"
    # O Swarm troca o container depois que o Easypanel responde.
    sleep "${LIVE_SETTLE:-30}"
    check
    echo "live-up: no ar em http://127.0.0.1:$PORT e http://$TAILSCALE_IP:$PORT"
    ;;
  *)
    echo "uso: scripts/live-up.sh [--check]" >&2
    exit 2
    ;;
esac
