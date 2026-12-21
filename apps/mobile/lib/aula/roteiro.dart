/// O roteiro da aula animada (o mesmo formato de `LessonStep.aula` na api) e o relógio de uma
/// fala, igual ao de `packages/core/src/lessons/aula.ts`.
library;

import 'dart:math' as math;

typedef CenaJson = Map<String, dynamic>;

class Cena {
  const Cena(this.json);
  final CenaJson json;

  String get em => json['em'] as String;
  List<String> get casas => [for (final casa in (json['casas'] as List?) ?? const []) casa as String];
  String? operator [](String campo) => json[campo] as String?;
}

class Fala {
  const Fala({required this.texto, required this.voz, required this.cenas});

  factory Fala.fromJson(Object? value) {
    final json = (value as Map).cast<String, dynamic>();
    return Fala(
      texto: json['texto'] as String,
      voz: json['voz'] as String,
      cenas: [for (final cena in json['cenas'] as List) Cena((cena as Map).cast<String, dynamic>())],
    );
  }

  final String texto;
  final String voz;
  final List<Cena> cenas;
}

class AulaPasso {
  const AulaPasso({required this.explica, required this.vez, required this.dica, required this.acerto, this.porque});

  static AulaPasso? fromJson(Object? value) {
    if (value == null) return null;
    final json = (value as Map).cast<String, dynamic>();
    return AulaPasso(
      explica: [for (final fala in json['explica'] as List) Fala.fromJson(fala)],
      vez: Fala.fromJson(json['vez']),
      dica: Fala.fromJson(json['dica']),
      acerto: Fala.fromJson(json['acerto']),
      porque: json['porque'] == null ? null : Fala.fromJson(json['porque']),
    );
  }

  final List<Fala> explica;
  final Fala vez;
  final Fala dica;
  final Fala acerto;

  /// A resposta do Pip a "por quê?".
  final Fala? porque;

  List<Fala> get abertura => [...explica, vez];
}

/// `[início em ms, fim em ms, índice do primeiro caractere da palavra]`.
typedef Marca = (int, int, int);

class PalavraDita {
  const PalavraDita(this.texto, this.inicio, this.de, this.ate, this.silabas);
  final String texto;
  final int inicio;
  final int de;
  final int ate;
  final int silabas;
}

final _palavra = RegExp(r'\S+');
final _vogais = RegExp(r'[aeiouáéíóúâêôãõà]+', caseSensitive: false, unicode: true);

List<PalavraDita> palavrasDaFala(String texto, [List<Marca> marcas = const []]) {
  var t = 250;
  return [
    for (final match in _palavra.allMatches(texto))
      () {
        final palavra = match[0]!;
        final inicio = match.start;
        final marca = marcas.where((m) => m.$3 >= inicio && m.$3 < inicio + palavra.length).firstOrNull;
        final de = marca?.$1 ?? t;
        final ate = marca?.$2 ?? t + 110 + palavra.length * 55;
        t = ate + (RegExp(r'[.!?:]$').hasMatch(palavra) ? 420 : (palavra.endsWith(',') ? 200 : 60));
        return PalavraDita(palavra, inicio, de, ate, math.max(1, _vogais.allMatches(palavra).length));
      }(),
  ];
}

int fimDaFala(List<PalavraDita> palavras) => (palavras.isEmpty ? 0 : palavras.last.ate) + 500;

/// O instante de cada cena: o da palavra em que o trecho `em` começa. Vem em ordem de tempo.
List<(int, Cena)> cenasNoTempo(Fala fala, List<PalavraDita> palavras) {
  final cenas = [
    for (final cena in fala.cenas)
      () {
        final i = fala.texto.indexOf(cena.em);
        final palavra =
            palavras.where((p) => i >= p.inicio && i < p.inicio + p.texto.length).firstOrNull ?? palavras.firstOrNull;
        return (palavra?.de ?? 0, cena);
      }(),
  ];
  return cenas..sort((a, b) => a.$1.compareTo(b.$1));
}

double bocaEm(int ms, List<PalavraDita> palavras) {
  final p = palavras.where((p) => ms >= p.de && ms < p.ate).firstOrNull;
  if (p == null) return 0;
  return math.sin((ms - p.de) / (p.ate - p.de) * math.pi * p.silabas).abs();
}
