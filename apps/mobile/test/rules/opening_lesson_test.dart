import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/api/models.dart';
import 'package:pawnly/rules/opening_lesson.dart';
import 'package:pawnly/rules/position.dart';

import '../support/repo.dart';

final _paridade = (readRepoJson('packages/core/src/openings/paridade.json') as Map).cast<String, dynamic>();

Opening _abertura(Object? json) => Opening.fromJson((json as Map).cast<String, dynamic>());

void main() {
  test('AB-17 o roteiro da aula é o da web nos casos de paridade', () {
    final aula = (_paridade['aula'] as Map).cast<String, dynamic>();
    final variacao = _abertura({
      'id': 'x',
      'name': 'x',
      'color': 'white',
      'level': 'x',
      'summary': 'x',
      'variations': [aula['variacao']],
    }).variations.single;
    final passos = montarAulaDeAbertura(variacao)!;
    expect([
      for (final p in passos)
        {'tipo': p.tipo.name, 'texto': p.fala.texto, 'seta': p.seta, 'lances': p.lances, 'pip': p.pip},
    ], aula['passos']);
  });

  test('AB-28 o nome da abertura é o da web nos casos de paridade', () {
    final nome = (_paridade['nome'] as Map).cast<String, dynamic>();
    final aberturas = Aberturas([for (final item in nome['aberturas'] as List) _abertura(item)]);
    final casos = nome['casos'] as List;
    expect(casos.length, greaterThanOrEqualTo(10));
    for (final caso in casos.cast<Map<String, dynamic>>()) {
      var position = Position.start();
      final moves = <String>[];
      for (final san in (caso['lances'] as String).split(' ').where((s) => s.isNotEmpty)) {
        final uci = position.uciOfSan(san)!;
        moves.add(uci);
        position = position.play(uci)!.position;
      }
      final achado = aberturas.naPartida(moves, caso['cor'] as String);
      expect(
        achado == null ? null : [achado.name, achado.variationName],
        caso['nome'],
        reason: '${caso['cor']}: ${caso['lances']}',
      );
    }
  });
}
