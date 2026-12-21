import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/data/events.dart';
import 'package:pawnly/features/clube/daily_screen.dart';
import 'package:pawnly/rules/position.dart';
import 'package:pawnly/rules/stages.dart';

import '../support/harness.dart';
import '../support/schema.dart';

void main() {
  setUpAll(loadAppFont);

  testWidgets('CLB-08 o lance do dia é resolvido no app e o evento vai para o servidor', (tester) async {
    final harness = await pumpApp(tester);
    final list = await tester.runAsync(loadDailyPuzzles);
    final puzzle = dailyPuzzleOf(list!, localDateOf(testNow));
    for (final item in list) {
      expect(Position.tryFen(item.fen)!.play(item.solution)!.move.mate, isTrue, reason: item.id);
    }

    await tapVisible(tester, find.byKey(const ValueKey('home-daily')));
    await settle(tester);
    // A lista vem do pacote do app: o carregamento é de verdade, fora do relógio do teste.
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 300)));
    await settle(tester);
    expect(find.byKey(const ValueKey('daily-clock')), findsOneWidget);
    await playMove(tester, puzzle.solution.substring(0, 2), puzzle.solution.substring(2, 4));
    await settle(tester);

    expect(find.textContaining('Mate! Resolvido'), findsWidgets);
    final solved = eventsOf(harness.api, 'daily.solved').single;
    expect(violations('PawnlyEvent', solved), isEmpty);
    expect(solved['payload']['puzzleId'], puzzle.id);
  });

  testWidgets('CLB-10 o caderno abre do Início, com o provador do Pip e os colegas', (tester) async {
    await pumpApp(tester);
    await tapVisible(tester, find.byKey(const ValueKey('home-album')));
    await settle(tester);
    expect(find.text('Caderno do clube'), findsOneWidget);
    expect(find.text('O Pip evolui'), findsOneWidget);
    expect(find.text('Os colegas'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  test('CLB-07 o Pip muda de fase nos mesmos marcos da web', () {
    expect([0, 2, 3, 6, 12, 24, 35, 36].map(pipStageOf), [0, 0, 1, 2, 3, 4, 4, 5]);
  });
}
