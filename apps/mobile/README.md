# Pawnly: app Android (Flutter)

As cinco áreas do Pawnly (lições, quebra-cabeças, aberturas, partida e progresso) sobre a mesma
api `/v1` da web. O app exige conta e entra com e-mail e senha (DA-10).

Tudo roda no Docker, sem SDK na máquina:

```bash
scripts/mobile.sh test   # pub get, analyze, testes (FakeEngine e api falsa) e contrato contra a api real
scripts/mobile.sh apk    # APK de debug em build/app/outputs/flutter-apk/app-debug.apk
```

- Base da api no APK: `MOBILE_API_BASE` (`--dart-define=API_BASE=...`). HTTP sem TLS só no debug.
- ABIs: arm64-v8a e x86_64.
- As capturas das telas, claro e escuro, saem em `build/telas/` a cada rodada de testes.
- Motor: Stockfish (GPL-3.0), ver `third_party/README.md`. Testes usam `FakeEngine`; nenhum teste
  roda o motor num aparelho.
