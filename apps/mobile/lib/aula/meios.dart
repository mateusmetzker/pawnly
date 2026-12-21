/// De onde vem a voz: o áudio pré-gerado que vai no pacote do app e, sem ele, a voz do aparelho.
library;

import 'dart:async';
import 'dart:convert';

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_tts/flutter_tts.dart';

import 'roteiro.dart';

abstract class Tocador {
  Future<void> play();
  Future<void> pause();
  Future<void> dispose();

  /// 1 é a velocidade normal.
  set velocidade(double ritmo);

  /// Onde o áudio está, em ms.
  int get posicao;
  set aoTerminar(void Function() fim);
}

abstract class AulaMeios {
  /// O áudio e as marcas de uma fala; `null` quando o pacote não os tem.
  Future<(Tocador, List<Marca>)?> carregar(String voz);

  /// Fala com a voz do aparelho; `null` quando não há. Devolve como calar.
  Future<void Function()?> falarNoAparelho(String texto, void Function() fim, {double ritmo = 1});
}

class _TocadorDeAsset implements Tocador {
  _TocadorDeAsset(this._player, this._source) {
    _player.onPositionChanged.listen((at) => posicao = at.inMilliseconds);
    _player.onPlayerComplete.listen((_) => _fim?.call());
  }

  final AudioPlayer _player;
  final Source _source;
  void Function()? _fim;
  var _comecou = false;

  @override
  int posicao = 0;

  @override
  set velocidade(double ritmo) => unawaited(_player.setPlaybackRate(ritmo));

  @override
  set aoTerminar(void Function() fim) => _fim = fim;

  @override
  Future<void> play() async {
    if (_comecou) return _player.resume();
    _comecou = true;
    await _player.play(_source);
  }

  @override
  Future<void> pause() => _player.pause();

  @override
  Future<void> dispose() => _player.dispose();
}

class MeiosDoAparelho implements AulaMeios {
  const MeiosDoAparelho();

  @override
  Future<(Tocador, List<Marca>)?> carregar(String voz) async {
    try {
      final json = jsonDecode(await rootBundle.loadString('assets/voz/$voz.json')) as List;
      final marcas = [
        for (final m in json.cast<List<dynamic>>())
          ((m[0] as num).toInt(), (m[1] as num).toInt(), (m[2] as num).toInt()),
      ];
      return (_TocadorDeAsset(AudioPlayer(), AssetSource('voz/$voz.mp3')), marcas);
    } on FlutterError {
      return null;
    }
  }

  @override
  Future<void Function()?> falarNoAparelho(String texto, void Function() fim, {double ritmo = 1}) async {
    try {
      final tts = FlutterTts();
      if (await tts.isLanguageAvailable('pt-BR') != true) return null;
      await tts.setLanguage('pt-BR');
      // No plugin, 0.5 é a velocidade normal.
      await tts.setSpeechRate(.5 * ritmo);
      tts.setCompletionHandler(fim);
      unawaited(tts.speak(texto));
      return () => unawaited(tts.stop());
    } on MissingPluginException {
      return null;
    }
  }
}

/// A voz que o app usa; os testes trocam por uma falsa.
AulaMeios aulaMeios = const MeiosDoAparelho();
