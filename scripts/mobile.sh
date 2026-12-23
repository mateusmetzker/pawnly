#!/usr/bin/env bash
# App Flutter (apps/mobile) no Docker: testes e APK de debug, sem SDK instalado na máquina.
#
#   scripts/mobile.sh test             # pub get, analyze, testes Dart e o teste de contrato contra a api real
#   scripts/mobile.sh apk              # APK de debug em apps/mobile/build/app/outputs/flutter-apk/app-debug.apk
#   scripts/mobile.sh release          # APK release assinado; publica em $PAWNLY_APK_DIR/pawnly.apk
#   scripts/mobile.sh flutter <args>   # qualquer comando do flutter dentro do container (ex.: flutter pub get)
#
# O container roda como o usuário do host, com o repositório montado e os caches (pub, Gradle,
# SDK do Flutter, SDK do Android) em volumes nomeados `pawnly-flutter-*`, criados na primeira vez.
# O teste de contrato sobe `db` e `api` num projeto próprio do Compose, sem publicar porta, e
# derruba tudo no fim. No fim, qualquer arquivo de apps/mobile que não seja do usuário do host
# volta para ele.
#
# Variáveis:
#   MOBILE_API_BASE   base da api embutida no APK (padrão no debug: http://10.0.2.2:8480, a máquina
#                     vista do emulador; obrigatória no release)
#   MOBILE_ABIS       ABIs do APK (padrão: android-arm64,android-x64; no release, android-arm64)
#   PAWNLY_KEYSTORE_DIR  pasta da chave do release (padrão: ~/.local/share/pawnly/keystore); guarde cópia
#   PAWNLY_APK_DIR    pasta que a stack no ar serve (padrão: ~/.local/share/pawnly/apk)
#   MOBILE_CPUS       limite de CPU do container (padrão: 4)
#   MOBILE_CONTRACT   0 pula o teste de contrato e avisa (padrão: 1)
#   MOBILE_FLUTTER_IMAGE  imagem do Flutter (padrão: ghcr.io/cirruslabs/flutter:3.44.0)
#
# As variáveis vêm do ambiente ou de `live.local` (ver live.local.example).
#
# Precisa do Docker: de dentro do sandbox dos agentes o socket é negado, rode fora dele.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$ROOT"
# shellcheck source=scripts/ler-live-local.sh
. "$ROOT/scripts/ler-live-local.sh"

IMAGE="${MOBILE_FLUTTER_IMAGE:-ghcr.io/cirruslabs/flutter:3.44.0}"
CPUS="${MOBILE_CPUS:-4}"
API_BASE="${MOBILE_API_BASE:-http://10.0.2.2:8480}"
ABIS="${MOBILE_ABIS:-android-arm64,android-x64}"
CONTRACT="${MOBILE_CONTRACT:-1}"
HOST_UID="$(id -u)"
HOST_GID="$(id -g)"
HASH="$(printf '%s' "$ROOT" | sha1sum | cut -c1-10)"
export COMPOSE_PROJECT_NAME="pawnly-mobile-$HASH"
COMPOSE=(docker compose --project-directory "$ROOT" -f "$ROOT/compose.yaml")
VOL_HOME=pawnly-flutter-home
VOL_SDK=pawnly-flutter-sdk
VOL_ANDROID=pawnly-flutter-android-sdk
MOUNTS=(-v "$VOL_HOME":/home/ubuntu -v "$VOL_SDK":/sdks/flutter -v "$VOL_ANDROID":/opt/android-sdk-linux -v "$ROOT":/work)
STACK_UP=0
# Regra de rede do release: sobrepõe a de src/main, fica fora do git e sai no fim do build.
RELEASE_NET="$ROOT/apps/mobile/android/app/src/release/res/xml/network_security_config.xml"
NET_WRITTEN=0

usage() {
  sed -n '2,7p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//' >&2
  exit 2
}

# Os volumes nascem com o conteúdo da imagem, que é do root. O Flutter recusa um SDK de outro
# dono ("dubious ownership"), então a posse passa para o usuário do host, uma vez só.
ensure_volumes() {
  local volume
  for volume in "$VOL_HOME" "$VOL_SDK" "$VOL_ANDROID"; do
    docker volume inspect "$volume" >/dev/null 2>&1 || docker volume create "$volume" >/dev/null
  done
  docker run --rm --name "pawnly-mobile-$HASH-volumes" --user 0:0 "${MOUNTS[@]:0:6}" "$IMAGE" bash -c "
    set -e
    for dir in /home/ubuntu /sdks/flutter /sdks/flutter/bin/flutter /opt/android-sdk-linux; do
      if [ \"\$(stat -c %u:%g \"\$dir\")\" != '$HOST_UID:$HOST_GID' ]; then
        echo 'mobile: ajustando a posse dos volumes do Flutter (só na primeira vez)' >&2
        chown -R '$HOST_UID:$HOST_GID' /home/ubuntu /sdks/flutter /opt/android-sdk-linux
        break
      fi
    done"
}

# Roda um comando em apps/mobile, dentro do container, como o usuário do host.
# uso: in_flutter <sufixo do nome> <opções extras do docker run...> -- <comando bash>
in_flutter() {
  local name="$1"
  shift
  local extra=()
  while [ "$1" != "--" ]; do
    extra+=("$1")
    shift
  done
  shift
  docker run --rm --name "pawnly-mobile-$HASH-$name" \
    --user "$HOST_UID:$HOST_GID" --cpus="$CPUS" \
    -e HOME=/home/ubuntu -e CI=true -e FLUTTER_SUPPRESS_ANALYTICS=true \
    "${MOUNTS[@]}" "${extra[@]}" -w /work/apps/mobile "$IMAGE" bash -c "$*"
}

# Devolve ao usuário do host o que tiver ficado com outro dono em apps/mobile.
restore_owner() {
  if [ -n "$(find "$ROOT/apps/mobile" ! -user "$HOST_UID" -print -quit 2>/dev/null)" ]; then
    docker run --rm --user 0:0 -v "$ROOT":/work "$IMAGE" chown -R "$HOST_UID:$HOST_GID" /work/apps/mobile || true
  fi
}

cleanup() {
  [ "$NET_WRITTEN" = 0 ] || rm -f "$RELEASE_NET"
  if [ "$STACK_UP" = 1 ]; then
    "${COMPOSE[@]}" down -v --remove-orphans >/dev/null 2>&1 || true
  fi
  restore_owner
}
trap cleanup EXIT

# Com a base em http, o release aceita HTTP em claro só para o host dela. Com https, nada muda.
write_release_net() {
  local host
  rm -f "$RELEASE_NET"
  case "$API_BASE" in
    https://*) return 0 ;;
    http://*) ;;
    *)
      echo "mobile: MOBILE_API_BASE precisa começar com http:// ou https:// ($API_BASE)" >&2
      return 2
      ;;
  esac
  host="${API_BASE#http://}"
  host="${host%%/*}"
  host="${host%%:*}"
  if ! [[ "$host" =~ ^[A-Za-z0-9.-]+$ ]]; then
    echo "mobile: host inválido em MOBILE_API_BASE ($API_BASE)" >&2
    return 2
  fi
  mkdir -p "$(dirname "$RELEASE_NET")"
  NET_WRITTEN=1
  cat >"$RELEASE_NET" <<XML
<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="false"/>
    <domain-config cleartextTrafficPermitted="true">
        <domain includeSubdomains="false">$host</domain>
    </domain-config>
</network-security-config>
XML
}

# Uma execução por vez no mesmo worktree: o projeto do Compose e a pasta de build são os mesmos.
lock() {
  exec 9>"${TMPDIR:-/tmp}/$COMPOSE_PROJECT_NAME.lock"
  if ! flock -n 9; then
    echo "mobile: outra execução está em andamento neste repositório; esperando." >&2
    flock 9
  fi
}

run_tests() {
  in_flutter test -- "flutter pub get && flutter analyze && flutter test --reporter expanded --exclude-tags contract"
}

# MOB-02: o ApiClient contra a api real. Sobe db e api, roda só os testes com a etiqueta
# `contract` na mesma rede e derruba a stack.
run_contract() {
  # O teste cria contas em sequência: o limite de taxa de auth sobe para não barrar.
  export RATE_LIMIT_AUTH="${RATE_LIMIT_AUTH:-1000}" RATE_LIMIT_PUBLIC="${RATE_LIMIT_PUBLIC:-1000}" RATE_LIMIT_ACCOUNT="${RATE_LIMIT_ACCOUNT:-1000}"
  STACK_UP=1
  "${COMPOSE[@]}" build api
  if ! "${COMPOSE[@]}" up -d --wait --wait-timeout "${MOBILE_WAIT_TIMEOUT:-300}" db api; then
    echo "mobile: db e api não ficaram saudáveis. Últimas linhas:" >&2
    "${COMPOSE[@]}" logs --tail 60 db api >&2 || true
    return 3
  fi
  in_flutter contract --network "${COMPOSE_PROJECT_NAME}_default" -e PAWNLY_API_BASE=http://api:3000 -- \
    "flutter test --reporter expanded --tags contract"
}

case "${1:-}" in
  test)
    lock
    ensure_volumes
    run_tests
    if [ "$CONTRACT" = 1 ]; then
      run_contract
    else
      echo "mobile: teste de contrato NÃO rodou (MOBILE_CONTRACT=0)." >&2
    fi
    ;;
  apk)
    lock
    ensure_volumes
    in_flutter apk -- "flutter pub get && flutter build apk --debug --dart-define=API_BASE='$API_BASE' --target-platform '$ABIS'"
    APK="$ROOT/apps/mobile/build/app/outputs/flutter-apk/app-debug.apk"
    test -f "$APK"
    echo "mobile: APK de debug em $APK ($(du -h "$APK" | cut -f1)), api em $API_BASE"
    ;;
  release)
    if [ -z "${MOBILE_API_BASE:-}" ]; then
      echo "mobile: defina MOBILE_API_BASE (no ambiente ou em live.local) com o endereço da api que o APK vai usar." >&2
      exit 2
    fi
    # Sem o áudio de todas as falas das aulas de abertura a entrega não sai.
    node --import tsx packages/content/scripts/gerar-voz.ts --conferir
    lock
    ensure_volumes
    KEY_DIR="${PAWNLY_KEYSTORE_DIR:-$HOME/.local/share/pawnly/keystore}"
    APK_DIR="${PAWNLY_APK_DIR:-$HOME/.local/share/pawnly/apk}"
    mkdir -p "$KEY_DIR" "$APK_DIR"
    chmod 700 "$KEY_DIR"
    # A chave é criada uma vez só: trocar de chave impede instalar a atualização por cima.
    if [ ! -f "$KEY_DIR/pawnly-release.jks" ]; then
      (umask 077 && printf 'alias=pawnly\npassword=%s\n' "$(head -c 24 /dev/urandom | base64 | tr -d '/+=')" >"$KEY_DIR/key.properties")
      in_flutter keygen -v "$KEY_DIR":/keys -- 'umask 077 && keytool -genkeypair -keystore /keys/pawnly-release.jks \
        -alias pawnly -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=Pawnly" \
        -storepass "$(sed -n "s/^password=//p" /keys/key.properties)" \
        -keypass "$(sed -n "s/^password=//p" /keys/key.properties)"'
      echo "mobile: chave nova em $KEY_DIR; guarde uma cópia fora desta máquina." >&2
    fi
    write_release_net
    in_flutter release -v "$KEY_DIR":/keys:ro -e PAWNLY_KEYSTORE_DIR=/keys -- \
      "flutter pub get && flutter build apk --release --dart-define=API_BASE='$API_BASE' --target-platform '${MOBILE_ABIS:-android-arm64}'"
    APK="$ROOT/apps/mobile/build/app/outputs/flutter-apk/app-release.apk"
    test -f "$APK"
    cp "$APK" "$APK_DIR/.pawnly.apk.tmp"
    chmod 644 "$APK_DIR/.pawnly.apk.tmp"
    mv "$APK_DIR/.pawnly.apk.tmp" "$APK_DIR/pawnly.apk"
    echo "mobile: APK release em $APK_DIR/pawnly.apk ($(du -h "$APK_DIR/pawnly.apk" | cut -f1)), api em $API_BASE"
    sha256sum "$APK_DIR/pawnly.apk"
    ;;
  flutter)
    shift
    lock
    ensure_volumes
    in_flutter cmd -- "flutter $(printf '%q ' "$@")"
    ;;
  *) usage ;;
esac
