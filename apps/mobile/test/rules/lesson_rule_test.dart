import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/api/models.dart';
import 'package:pawnly/rules/lesson_rule.dart';
import 'package:pawnly/rules/position.dart';

import '../support/repo.dart';

void main() {
  test('MOB-01 lição: o lance esperado do passo é reconhecido', () {
    expect(checkStepMove(['e2e4'], 'e2e4'), StepVerdict.expected);
  });

  test('MOB-01 lição: lance diferente do esperado, legal ou não, não conclui o passo', () {
    expect(checkStepMove(['e2e4'], 'e2e3'), StepVerdict.other, reason: 'e2e3 é legal, mas não é o esperado');
    expect(checkStepMove(['e2e4'], 'e2e5'), StepVerdict.other, reason: 'e2e5 nem é legal');
    expect(checkStepMove(['e7e8q'], 'e7e8r'), StepVerdict.other, reason: 'a peça da promoção faz parte do lance');
  });

  test('MOB-01 lição: passo com mais de um lance esperado aceita qualquer um deles', () {
    expect(checkStepMove(['g1f3', 'g1h3'], 'g1h3'), StepVerdict.expected);
    expect(checkStepMove(['g1f3', 'g1h3'], 'g1e2'), StepVerdict.other);
  });

  test('MOB-01 lição: reabrir retoma no passo guardado, e no último se a lição perdeu passos', () {
    expect(resumeStep(6, 0), 0);
    expect(resumeStep(6, 2), 2);
    expect(resumeStep(4, 9), 3);
    expect(resumeStep(0, 3), 0);
  });

  test('MOB-01 lição: o avanço depois do acerto cabe nos 500 ms do critério', () {
    expect(kStepAdvance, lessThanOrEqualTo(const Duration(milliseconds: 500)));
  });

  test('MOB-01 lição: todo lance esperado das lições do repositório é legal e reconhecido', () {
    final files = repoJsonFiles('packages/content/data/lessons');
    expect(files, isNotEmpty);
    for (final file in files) {
      final lesson = Lesson.fromJson((jsonDecode(file.readAsStringSync()) as Map).cast<String, dynamic>());
      for (final (index, step) in lesson.steps.indexed) {
        final position = Position.tryFen(step.fen);
        expect(position, isNotNull, reason: '${lesson.id}#$index: FEN que o app não lê');
        for (final uci in step.expected) {
          expect(position!.play(uci), isNotNull, reason: '${lesson.id}#$index: $uci não é legal');
          expect(checkStepMove(step.expected, uci), StepVerdict.expected);
        }
        // Um passo pode ter o esperado como único lance legal (sair de um xeque): aí o
        // "outro lance" é um que nenhuma peça faz.
        final other = position!.legalMoves().firstWhere((uci) => !step.expected.contains(uci), orElse: () => 'a1a1');
        expect(checkStepMove(step.expected, other), StepVerdict.other, reason: '${lesson.id}#$index: $other');
      }
    }
  });
}
