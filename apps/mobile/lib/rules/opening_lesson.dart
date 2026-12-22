/// O roteiro da aula de uma variação e o nome da abertura na partida. O mesmo comportamento de
/// `packages/core/src/openings/aula.ts` e `name.ts`; os casos de `paridade.json` valem para os dois.
library;

import '../api/models.dart';
import '../aula/roteiro.dart';
import 'position.dart';

enum TipoDePasso { abre, lance, ideia }

class PassoDaAula {
  const PassoDaAula({
    required this.tipo,
    required this.fala,
    required this.position,
    required this.lances,
    required this.pip,
    this.seta,
    this.ultimo,
  });

  final TipoDePasso tipo;
  final Fala fala;

  /// A posição na tela enquanto a fala é dita (depois do lance, num passo de lance).
  final Position position;

  /// O lance do passo, em UCI: a seta vai da origem ao destino dele.
  final String? seta;

  /// O último lance jogado no tabuleiro, em UCI.
  final String? ultimo;

  /// Quantos lances da linha já estão no tabuleiro.
  final int lances;

  /// A casa onde o Pip fica, sem tapar peça nem a seta.
  final String pip;
}

const _lugares = ['b3', 'g3', 'b6', 'g6', 'a2', 'h2', 'c4', 'f4', 'a5', 'h5', 'a3', 'h3'];

/// O Pip ocupa a casa dele e a de cima na tela: de Pretas, a fileira de cima é a de número menor.
String _lugarDoPip(Position position, String? seta, String color) {
  final acima = color == 'white' ? 1 : -1;
  final cheias = {...position.pieces.keys, if (seta != null) ...[seta.substring(0, 2), seta.substring(2, 4)]};
  return _lugares.firstWhere(
    (casa) => !cheias.contains(casa) && !cheias.contains('${casa[0]}${int.parse(casa[1]) + acima}'),
    orElse: () => 'h4',
  );
}

/// `null` quando a linha tem um lance ilegal: sem aula, como sem treino.
List<PassoDaAula>? montarAulaDeAbertura(OpeningVariation variation, [String color = 'white']) {
  var position = Position.start();
  final passos = <PassoDaAula>[];
  void passo(TipoDePasso tipo, Fala fala, String? seta, String? ultimo, int lances) => passos.add(
    PassoDaAula(
      tipo: tipo,
      fala: fala,
      position: position,
      seta: seta,
      ultimo: ultimo,
      lances: lances,
      pip: _lugarDoPip(position, seta, color),
    ),
  );

  passo(TipoDePasso.abre, variation.aula.abre, null, null, 0);
  String? ultimo;
  for (final (i, node) in variation.line.indexed) {
    final uci = position.uciOfSan(node.san);
    final feito = uci == null ? null : position.play(uci);
    if (feito == null) return null;
    position = feito.position;
    ultimo = feito.move.uci;
    passo(TipoDePasso.lance, Fala(texto: node.why, voz: node.voz, cenas: const []), ultimo, ultimo, i + 1);
  }
  for (final ideia in variation.aula.ideias) {
    passo(TipoDePasso.ideia, ideia, null, ultimo, variation.line.length);
  }
  return passos;
}

class NomeDaAbertura {
  const NomeDaAbertura({required this.openingId, required this.name, this.variationId, this.variationName});
  final String openingId;
  final String name;

  /// Só quando uma única variação da abertura contém a posição.
  final String? variationId;
  final String? variationName;
}

class _Entrada {
  _Entrada(this.openingId, this.name, this.color);
  final String openingId;
  final String name;
  final String color;
  final Map<String, String> variations = {};
}

/// Peças, vez e roques: outra ordem de lances que chegue à posição dá o mesmo nome.
String _chave(Position position) => position.fen.split(' ').take(3).join(' ');

class Aberturas {
  Aberturas(List<Opening> openings) {
    for (final opening in openings) {
      for (final variation in opening.variations) {
        var position = Position.start();
        for (final node in variation.line) {
          final uci = position.uciOfSan(node.san);
          final feito = uci == null ? null : position.play(uci);
          if (feito == null) break;
          position = feito.position;
          final entradas = _indice.putIfAbsent(_chave(position), () => {});
          entradas
              .putIfAbsent(opening.id, () => _Entrada(opening.id, opening.name, opening.color))
              .variations[variation.id] = variation.name;
        }
      }
    }
  }

  final Map<String, Map<String, _Entrada>> _indice = {};

  /// O da única abertura que contém a posição. Quando há aberturas das duas cores (a Siciliana e
  /// "Contra a Siciliana"), valem as da cor que a pessoa joga.
  NomeDaAbertura? _nome(Position position, String color) {
    final todas = _indice[_chave(position)]?.values.toList() ?? const <_Entrada>[];
    final daCor = [for (final entrada in todas) if (entrada.color == color) entrada];
    final candidatas = daCor.isEmpty ? todas : daCor;
    if (candidatas.length != 1) return null;
    final unica = candidatas.single;
    final variacao = unica.variations.length == 1 ? unica.variations.entries.single : null;
    return NomeDaAbertura(
      openingId: unica.openingId,
      name: unica.name,
      variationId: variacao?.key,
      variationName: variacao?.value,
    );
  }

  /// O nome que a partida mostra: o da última posição reconhecida. [moves] em UCI.
  NomeDaAbertura? naPartida(Iterable<String> moves, String color) {
    var position = Position.start();
    NomeDaAbertura? ultimo;
    for (final uci in moves) {
      final feito = position.play(uci);
      if (feito == null) break;
      position = feito.position;
      ultimo = _nome(position, color) ?? ultimo;
    }
    return ultimo;
  }
}
