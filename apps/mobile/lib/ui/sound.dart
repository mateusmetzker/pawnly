/// Os sons do jogo. O app liga o tocador em `main`; sem ele (testes) nada toca.
library;

import 'dart:async';

import 'package:audioplayers/audioplayers.dart';

/// Os dez sons; o nome é o do arquivo em `assets/sounds/`.
enum GameSound { inicio, lance, captura, roque, xeque, promocao, ilegal, vitoria, derrota, empate }

/// Ajuste "Som das peças".
bool pieceSounds = true;

/// Quem toca cada som.
void Function(GameSound sound)? pieceSoundPlayer;

void playSound(GameSound sound) {
  if (pieceSounds) pieceSoundPlayer?.call(sound);
}

/// O som do resultado (`win`, `loss` ou `draw`), do ponto de vista da pessoa.
GameSound resultSound(String result) => switch (result) {
  'win' => GameSound.vitoria,
  'loss' => GameSound.derrota,
  _ => GameSound.empate,
};

/// Os sons se misturam com o que estiver tocando. Se pedissem o foco de áudio, o Android pausaria
/// a fala do Pip a cada lance, e a aula parava ali.
final AudioContext kClackContext = AudioContext(
  android: const AudioContextAndroid(audioFocus: AndroidAudioFocus.none),
  iOS: AudioContextIOS(category: AVAudioSessionCategory.ambient),
);

/// Um tocador por som, já carregado, para o lance não esperar pelo arquivo.
void Function(GameSound sound) assetSounds() {
  Future<AudioPlayer> load(GameSound sound) async {
    final player = AudioPlayer();
    await player.setPlayerMode(PlayerMode.lowLatency);
    await player.setAudioContext(kClackContext);
    // Sem isto o `stop` solta o arquivo, e cada toque o carregaria de novo.
    await player.setReleaseMode(ReleaseMode.stop);
    await player.setSource(AssetSource('sounds/${sound.name}.wav'));
    return player;
  }

  final players = {for (final sound in GameSound.values) sound: load(sound)};
  for (final player in players.values) {
    player.ignore();
  }
  return (sound) => unawaited(
    players[sound]!
        .then((player) async {
          // O tocador rápido não avisa que terminou: sem parar antes, o segundo toque não sai.
          await player.stop();
          await player.resume();
        })
        .catchError((_) {}),
  );
}
