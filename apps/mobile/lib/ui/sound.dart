/// O som da peça na madeira. O app liga o tocador em `main`; sem ele (testes) nada toca.
library;

import 'dart:async';

import 'package:audioplayers/audioplayers.dart';

/// Ajuste "Som das peças".
bool pieceSounds = true;

/// Quem toca o estalo; `true` é o de captura.
void Function(bool capture)? pieceSoundPlayer;

void clack({bool capture = false}) {
  if (pieceSounds) pieceSoundPlayer?.call(capture);
}

void Function(bool capture) assetClack() {
  final player = AudioPlayer();
  return (capture) => unawaited(
    player.play(AssetSource(capture ? 'sounds/capture.wav' : 'sounds/clack.wav'), mode: PlayerMode.lowLatency).catchError((_) {}),
  );
}
