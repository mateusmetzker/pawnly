import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/rules/levels.dart';

import '../support/repo.dart';

void main() {
  test('MOB-01 níveis da CPU: a tabela do app é a de packages/core/src/game/levels.json', () {
    final json = (readRepoJson('packages/core/src/game/levels.json') as List).cast<Map<String, dynamic>>();
    expect(kLevels.length, json.length);
    expect(json.length, 8);
    for (final (index, expected) in json.indexed) {
      final level = kLevels[index];
      expect(level.level, expected['level'], reason: 'nível ${index + 1}');
      expect(level.name, expected['name'], reason: 'nome do nível ${index + 1}');
      expect(level.rating, expected['rating'], reason: 'rating do nível ${index + 1}');
      expect(level.label, expected['label'], reason: 'rótulo do nível ${index + 1}');
      expect(level.elo, expected['elo'], reason: 'UCI_Elo do nível ${index + 1}');
      expect(level.skill, expected['skill'], reason: 'Skill Level do nível ${index + 1}');
      expect(level.depth, expected['depth'], reason: 'profundidade do nível ${index + 1}');
      expect(level.movetime, expected['movetime'], reason: 'tempo do nível ${index + 1}');
    }
  });

  test('MOB-01 níveis da CPU: o comando de busca usa a profundidade e o tempo do nível', () {
    final json = (readRepoJson('packages/core/src/game/levels.json') as List).cast<Map<String, dynamic>>();
    for (final expected in json) {
      expect(
        goCommand(expected['level'] as int),
        expected['depth'] == null
            ? 'go movetime ${expected['movetime']}'
            : 'go depth ${expected['depth']} movetime ${expected['movetime']}',
      );
    }
    expect(() => goCommand(0), throwsArgumentError);
    expect(() => goCommand(9), throwsArgumentError);
  });

  test('MOB-01 níveis da CPU: o tempo de busca cabe no limite de resposta de cada nível', () {
    // PLY-03: até 3 s nos níveis 1 a 6 e até 8 s nos níveis 7 e 8.
    for (final level in kLevels) {
      final limit = level.level <= 6 ? 3000 : 8000;
      expect(level.movetime, lessThan(limit), reason: 'nível ${level.level}');
    }
  });

  test('RAT-01 o app manda ao motor as mesmas opções da web', () {
    expect(engineOptions(1), ['setoption name UCI_LimitStrength value false', 'setoption name Skill Level value 0']);
    expect(engineOptions(4), ['setoption name UCI_LimitStrength value true', 'setoption name UCI_Elo value 1500']);
    expect(engineOptions(8), kHintOptions);
  });
}
