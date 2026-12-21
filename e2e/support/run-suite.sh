#!/usr/bin/env bash
# Roda dentro do container do e2e (ver scripts/e2e-docker.sh). Os argumentos vão para `playwright test`.
#
# O projeto `offline` liga uma chave que faz o nginx responder 503 a tudo, então ele roda
# depois dos outros e sozinho. Aqui isso são duas execuções: primeiro os quatro projetos de
# tela, depois `offline` com --no-deps. Assim um filtro de arquivo (as specs de um slice)
# vale para as duas, e pedir uma spec offline não arrasta a suíte inteira como dependência.
set -u

cd "$(dirname "${BASH_SOURCE[0]}")/.."

PW=(npx playwright test --reporter=list)
SCREENS=(--project=desktop-claro --project=mobile-escuro --project=desktop-escuro --project=mobile-claro)
OFFLINE=(--project=offline --no-deps)

# Quem escolhe o projeto na mão roda do jeito que pediu.
for arg in "$@"; do
  case "$arg" in
    --project | --project=* | --list | --ui | --help | -h) exec "${PW[@]}" "$@" ;;
  esac
done

has_tests() {
  "${PW[@]}" --list "$@" >/dev/null 2>&1
}

run_screens=0
run_offline=0
has_tests "${SCREENS[@]}" "$@" && run_screens=1
has_tests "${OFFLINE[@]}" "$@" && run_offline=1

# Nada a rodar: deixa o próprio Playwright dizer por quê (filtro sem spec é erro, não sucesso).
if [ "$run_screens" = 0 ] && [ "$run_offline" = 0 ]; then
  exec "${PW[@]}" "$@"
fi

status=0
if [ "$run_screens" = 1 ]; then
  "${PW[@]}" "${SCREENS[@]}" "$@" || status=$?
fi
if [ "$run_offline" = 1 ]; then
  echo
  echo "== projeto offline (sozinho, em série) =="
  "${PW[@]}" "${OFFLINE[@]}" "$@" || { code=$?; [ "$status" -ne 0 ] || status=$code; }
fi
exit "$status"
