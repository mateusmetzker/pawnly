#!/usr/bin/env bash
# Constrói as imagens, entrega ao script de publicação de quem mantém a stack e confere no ar.
#
#   scripts/live-up.sh            # constrói, publica a api e a web e confere
#   scripts/live-up.sh --check    # só confere `/` e `/v1/health`
#
# Para subir só nesta máquina não precisa dele: use compose.live.yaml.
#
# Variáveis, do ambiente ou de `live.local` (ver live.local.example):
#   LIVE_HOST          outro endereço em que a web atende na porta 8480, além de 127.0.0.1 (opcional)
#   LIVE_DEPLOY        script Python de publicação, chamado com `implantar <tag>` (obrigatório para publicar)
#   LIVE_IMAGE_PREFIX  prefixo das imagens: <prefixo>-api:<tag> e <prefixo>-web:<tag> (padrão: pawnly)
#
# Precisa do Docker: rode fora do sandbox dos agentes.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$ROOT"
# shellcheck source=scripts/ler-live-local.sh
. "$ROOT/scripts/ler-live-local.sh"

# Projeto do Compose usado só para construir as imagens: nada sobe por ele.
export COMPOSE_PROJECT_NAME="pawnly-build"
# A pasta do APK precisa existir antes: criada pelo Docker, ela nasceria do root.
mkdir -p "${PAWNLY_APK_DIR:-$HOME/.local/share/pawnly/apk}"
PORT=8480
LIVE_HOST="${LIVE_HOST:-}"
COMPOSE=(docker compose --project-directory "$ROOT" -f "$ROOT/compose.yaml")
LIVE_DEPLOY="${LIVE_DEPLOY:-}"
LIVE_IMAGE_PREFIX="${LIVE_IMAGE_PREFIX:-pawnly}"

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
  if [ -n "$LIVE_HOST" ]; then
    check_one "http://$LIVE_HOST:$PORT" || failed=1
  fi
  return "$failed"
}

case "${1:-}" in
  --check)
    check
    ;;
  "")
    if [ ! -f "$LIVE_DEPLOY" ]; then
      echo "live-up: defina LIVE_DEPLOY (no ambiente ou em live.local) com o seu script de publicação." >&2
      echo "live-up: para subir só nesta máquina: docker compose -f compose.yaml -f compose.live.yaml up -d --build" >&2
      exit 2
    fi
    # Sem o áudio de todas as falas das aulas de abertura a entrega não sai.
    node --import tsx packages/content/scripts/gerar-voz.ts --conferir
    "${COMPOSE[@]}" build
    TAG="$(sed -n 's/^version: *\([0-9.]*\).*/\1/p' apps/mobile/pubspec.yaml)-$(git rev-parse --short HEAD)"
    # Com mudança sem commit, a tag leva a hora para não repetir a de outro conteúdo.
    [ -z "$(git status --porcelain -- apps packages docker)" ] || TAG="$TAG-$(date +%Y%m%d%H%M%S)"
    for servico in api web; do
      docker tag "pawnly-build-$servico" "$LIVE_IMAGE_PREFIX-$servico:$TAG"
    done
    python3 "$LIVE_DEPLOY" implantar "$TAG"
    # O orquestrador pode trocar o container depois que o script responde.
    sleep "${LIVE_SETTLE:-30}"
    check
    echo "live-up: no ar em http://127.0.0.1:$PORT${LIVE_HOST:+ e http://$LIVE_HOST:$PORT}"
    ;;
  *)
    echo "uso: scripts/live-up.sh [--check]" >&2
    exit 2
    ;;
esac
