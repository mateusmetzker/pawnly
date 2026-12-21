import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/pip/pip.dart';

import '../support/fake_api.dart';
import '../support/fixtures.dart';
import '../support/harness.dart';
import '../support/schema.dart';

Future<void> openPuzzle(WidgetTester tester) async {
  await tester.tap(find.byKey(const ValueKey('tab-treinar')));
  await settle(tester);
  await tester.tap(find.byKey(const ValueKey('train-puzzles')));
  await settle(tester);
}

void main() {
  setUpAll(loadAppFont);

  testWidgets('MOB-01 quebra-cabeças: lance errado mostra o Pip errou, devolve a peça e não pune', (tester) async {
    final harness = await pumpApp(tester);
    await openPuzzle(tester);
    final before = boardPieces(tester);

    await playMove(tester, 'a1', 'a7');
    await settle(tester);

    final pip = tester.widget<PipSay>(find.byKey(const ValueKey('puzzle-pip-wrong')));
    expect(pip.mood, PipMood.errou);
    expect(pip.text, 'Não foi dessa vez, tente de novo.');
    expect(boardPieces(tester), before);
    expect(find.text('Erros: 1'), findsOneWidget);
    expect(harness.api.events, isEmpty);
  });

  testWidgets('MOB-01 quebra-cabeças: o lance certo resolve, envia o evento e o rating vem do servidor', (tester) async {
    final harness = await pumpApp(tester);
    await openPuzzle(tester);
    harness.api.onSync = (_) => snapshotJson(rating: 612, solved: 1, lastPuzzle: {'puzzleId': 'pz-1', 'delta': 12});

    await playMove(tester, 'a1', 'a8');
    await settle(tester);

    expect(tester.widget<PipSay>(find.byKey(const ValueKey('puzzle-pip-ok'))).mood, PipMood.feliz);
    final solved = eventsOf(harness.api, 'puzzle.solved').single;
    expect(violations('PawnlyEvent', solved), isEmpty);
    expect(solved['payload'], {'puzzleId': 'pz-1', 'puzzleRating': 640, 'misses': 0, 'hintUsed': false});
    expect(find.text('Rating 612 +12'), findsOneWidget);
  });

  testWidgets('MOB-01 quebra-cabeças: a dica aponta a peça e marca o quebra-cabeça como resolvido com ajuda', (tester) async {
    final harness = await pumpApp(tester);
    await openPuzzle(tester);

    await tapVisible(tester, find.text('Dica'));
    expect(boardOf(tester).target, 'a1');
    await playMove(tester, 'a1', 'a8');
    await settle(tester);

    expect((eventsOf(harness.api, 'puzzle.solved').single['payload'] as Map)['hintUsed'], isTrue);
  });

  testWidgets('MOB-01 quebra-cabeças: o adversário responde e o app espera o lance seguinte', (tester) async {
    final api = FakeApi()..puzzles = [puzzleJson('pz-2l', solution: const ['a1a7', 'g8f8', 'a7a8'], mateIn: null)];
    final harness = await pumpApp(tester, api: api);
    await openPuzzle(tester);

    await playMove(tester, 'a1', 'a7');
    await tester.pump(const Duration(milliseconds: 700));
    await settle(tester);
    expect(boardPieces(tester)['f8'], 'bk');
    expect(harness.api.events, isEmpty);

    await playMove(tester, 'a7', 'a8');
    await settle(tester);
    expect(eventsOf(harness.api, 'puzzle.solved'), hasLength(1));
  });

  testWidgets('MOB-01 quebra-cabeças: sem rede e sem lote baixado, o Pip diz o porquê e há como tentar de novo', (tester) async {
    final harness = await pumpApp(tester);
    harness.api.offline = true;
    await openPuzzle(tester);

    expect(find.text('Sem internet e sem quebra-cabeças baixados, conecte-se para baixar 20.'), findsOneWidget);
    harness.api.offline = false;
    await tapVisible(tester, find.text('Tentar de novo'));
    await settle(tester);
    expect(boardPieces(tester)['a1'], 'wr');
  });

  testWidgets('MOB-01 quebra-cabeças: o lote baixado resolve sem rede e o evento espera', (tester) async {
    final harness = await pumpApp(tester);
    await openPuzzle(tester);
    await goBack(tester);
    harness.api.offline = true;
    await tester.tap(find.byKey(const ValueKey('train-puzzles')));
    await settle(tester);

    await playMove(tester, 'a1', 'a8');
    await settle(tester);

    expect(harness.state.pendingCount, 1);
    expect(harness.state.pendingEvents.single.payload['puzzleId'], 'pz-1');
    expect(find.textContaining('Resolvido e guardado no aparelho'), findsOneWidget);
  });

  testWidgets('PUZ-03 os erros não zeram ao reabrir o quebra-cabeça nem ao reabrir o app', (tester) async {
    final harness = await pumpApp(tester);
    await openPuzzle(tester);
    await playMove(tester, 'a1', 'a7');
    await settle(tester);

    await goBack(tester);
    await tester.tap(find.byKey(const ValueKey('train-puzzles')));
    await settle(tester);
    expect(find.text('Erros: 1'), findsOneWidget);

    final stored = <String, Object>{
      for (final key in harness.state.prefs.getKeys()) key: harness.state.prefs.get(key)!,
    };
    await tester.pumpWidget(const SizedBox());
    final again = await pumpApp(tester, stored: stored);
    await openPuzzle(tester);
    expect(find.text('Erros: 1'), findsOneWidget);
    await playMove(tester, 'a1', 'a8');
    await settle(tester);
    expect(eventsOf(again.api, 'puzzle.solved').single['payload'], containsPair('misses', 1));
  });

  testWidgets('PUZ-04 a dica não é esquecida ao reabrir o quebra-cabeça', (tester) async {
    final harness = await pumpApp(tester);
    await openPuzzle(tester);
    await tapVisible(tester, find.text('Dica'));

    await goBack(tester);
    await tester.tap(find.byKey(const ValueKey('train-puzzles')));
    await settle(tester);
    await playMove(tester, 'a1', 'a8');
    await settle(tester);

    expect(eventsOf(harness.api, 'puzzle.solved').single['payload'], containsPair('hintUsed', true));
  });
}
