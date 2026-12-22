import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/engine/fake_engine.dart';

import '../support/fake_api.dart';
import '../support/harness.dart';

Future<void> _partida(WidgetTester tester) async {
  await tester.tap(find.byKey(const ValueKey('tab-treinar')));
  await settle(tester);
  await tester.tap(find.byKey(const ValueKey('train-game')));
  await settle(tester);
  await tapVisible(tester, find.byKey(const ValueKey('start-game')));
  await settle(tester);
}

/// 1. e4 e5 2. Cf3 Cc6 3. Bc4 Bc5, a linha do Giuoco Piano.
Future<void> _giuoco(WidgetTester tester) async {
  for (final (from, to) in const [('e2', 'e4'), ('g1', 'f3'), ('f1', 'c4')]) {
    await playMove(tester, from, to);
    await tester.pump(const Duration(milliseconds: 600));
    await settle(tester);
  }
}

FakeEngine _motor() => FakeEngine(moves: ['e7e5', 'b8c6', 'f8c5']);

void main() {
  setUpAll(loadAppFont);

  testWidgets('AB-32 a partida mostra o nome, tocar abre a aula e a partida continua salva', (tester) async {
    final harness = await pumpApp(tester, engine: _motor());
    await _partida(tester);
    await _giuoco(tester);
    expect(find.text('Abertura Italiana: Giuoco Piano'), findsOneWidget);

    await tapVisible(tester, find.byKey(const ValueKey('game-opening')));
    await settle(tester);
    expect(find.byKey(const ValueKey('skip-lesson')), findsOneWidget);
    expect(find.textContaining('Giuoco Piano · '), findsOneWidget);
    expect(harness.state.localGame!.moves, ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5']);

    await goBack(tester);
    expect(boardPieces(tester)['c4'], 'wb');
    expect(boardPieces(tester)['c5'], 'bb');
  });

  testWidgets('AB-33 sem o conteúdo de aberturas a partida segue sem nome e sem erro', (tester) async {
    final api = FakeApi()..notImplemented.add('GET /v1/content/openings');
    await pumpApp(tester, api: api, engine: _motor());
    await _partida(tester);
    await _giuoco(tester);
    expect(find.byKey(const ValueKey('game-opening')), findsNothing);
    expect(boardPieces(tester)['c5'], 'bb');
    expect(find.byKey(const ValueKey('engine-failed')), findsNothing);
    expect(tester.takeException(), isNull);
  });
}
