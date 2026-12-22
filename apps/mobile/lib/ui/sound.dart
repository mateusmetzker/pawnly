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

/// O estalo se mistura com o que estiver tocando. Se pedisse o foco de áudio, o Android pausaria
/// a fala do Pip a cada lance, e a aula parava ali.
final AudioContext kClackContext = AudioContext(
  android: const AudioContextAndroid(audioFocus: AndroidAudioFocus.none),
  iOS: AudioContextIOS(category: AVAudioSessionCategory.ambient),
);

void Function(bool capture) assetClack() {
  final player = AudioPlayer();
  return (capture) => unawaited(
    player
        .play(
          AssetSource(capture ? 'sounds/capture.wav' : 'sounds/clack.wav'),
          mode: PlayerMode.lowLatency,
          ctx: kClackContext,
        )
        .catchError((_) {}),
  );
}
