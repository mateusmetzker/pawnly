import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/rules/levels.dart';
import 'package:pawnly/engine/chess_engine.dart';
import 'package:pawnly/engine/fake_engine.dart';
import 'package:pawnly/features/partida/game_screen.dart';

import 'package:flutter_svg/flutter_svg.dart';
import 'package:pawnly/l10n/texts.dart';
import 'package:pawnly/ui/kit.dart';

import '../support/harness.dart';
import '../support/schema.dart';

Future<void> openGame(WidgetTester tester) async {
  await tester.tap(find.byKey(const ValueKey('tab-treinar')));
  await settle(tester);
  await tester.tap(find.byKey(const ValueKey('train-game')));
  await settle(tester);
}

Future<void> startGame(WidgetTester tester, {String? color, int? level}) async {
  await openGame(tester);
  if (color != null) await tapVisible(tester, find.text(color));
  if (level != null) await tapVisible(tester, find.bySemanticsLabel('Rating ${levelInfo(level).label}'));
  await tapVisible(tester, find.byKey(const ValueKey('start-game')));
  // de Pretas o computador abre, e pensa antes
  await answer(tester);
}

Future<void> move(WidgetTester tester, String from, String to) async {
  await playMove(tester, from, to);
  await answer(tester);
}

/// O computador pensa pelo menos [kCpuMinThink].
Future<void> answer(WidgetTester tester) async {
  await tester.pump(kCpuMinThink);
  await settle(tester);
}

String textOf(WidgetTester tester, String key) => tester.widget<Text>(find.byKey(ValueKey(key))).data!;

void main() {
  setUpAll(loadAppFont);

  testWidgets('MOB-01 partida: a CPU responde no nível escolhido e a partida fica guardada', (tester) async {
    final engine = FakeEngine(moves: ['e7e5']);
    final harness = await pumpApp(tester, engine: engine);
    await startGame(tester, level: 3);
    await move(tester, 'e2', 'e4');

    expect(engine.requests.single.level, 3);
    expect(boardPieces(tester)['e5'], 'bp');
    expect(harness.state.localGame!.moves, ['e2e4', 'e7e5']);
    expect(violations('GameDoc', harness.api.game), isEmpty);

    // Fechar e reabrir retoma na mesma posição.
    await goBack(tester);
    await tester.tap(find.byKey(const ValueKey('train-game')));
    await settle(tester);
    expect(boardPieces(tester)['e4'], 'wp');
    expect(boardPieces(tester)['e5'], 'bp');
  });

  testWidgets('MOB-01 partida: de Pretas a CPU abre o jogo', (tester) async {
    await pumpApp(tester, engine: FakeEngine(moves: ['d2d4']));
    await startGame(tester, color: 'Pretas');

    expect(boardPieces(tester)['d4'], 'wp');
    expect(boardOf(tester).orientation, 'black');
  });

  testWidgets('AB-45 o computador pensa pelo menos 600 ms, com o seu lance já no tabuleiro', (tester) async {
    await pumpApp(tester, engine: FakeEngine(moves: ['e7e5']));
    await startGame(tester);
    await playMove(tester, 'e2', 'e4');
    await tester.pump(const Duration(milliseconds: 500));
    expect(boardPieces(tester)['e4'], 'wp');
    expect(boardPieces(tester)['e5'], isNull);
    expect(tester.widget<Pill>(find.byKey(const ValueKey('turn'))).text, T.cpuTurn);
    expect(find.text(T.computerThinking), findsOneWidget);
    expect(tester.widget<PButton>(find.byKey(const ValueKey('game-hint'))).onPressed, isNotNull);
    await tester.pump(const Duration(milliseconds: 200));
    await settle(tester);
    expect(boardPieces(tester)['e5'], 'bp');
  });

  testWidgets('AB-46 a peça não é remontada ao escolher nem depois do lance (a piscada)', (tester) async {
    await pumpApp(tester, engine: FakeEngine(moves: ['e7e5']));
    await startGame(tester);
    // o movimento é ligado já na partida: com o Pip animando desde o começo a tela nunca assenta
    tester.platformDispatcher.accessibilityFeaturesTestValue = const FakeAccessibilityFeatures();
    await tester.pump();
    Element svg(String key) => tester.element(
      find.descendant(of: find.byKey(ValueKey(key)), matching: find.byType(SvgPicture)),
    );
    final parado = svg('piece-d2-wp');
    await tapSquare(tester, 'd2');
    expect(identical(svg('piece-d2-wp'), parado), isTrue, reason: 'escolhida');
    await tapSquare(tester, 'd2');
    await playMove(tester, 'e2', 'e4');
    await tester.pump(const Duration(milliseconds: 100));
    final jogada = svg('piece-e4-wp');
    await tester.pump(const Duration(milliseconds: 800));
    await tester.pump(const Duration(milliseconds: 400));
    expect(boardPieces(tester)['e5'], 'bp');
    expect(identical(svg('piece-e4-wp'), jogada), isTrue, reason: 'deixou de ser o último lance');
  });

  testWidgets('MOB-01 partida: lance ilegal é recusado e a posição não muda', (tester) async {
    final engine = FakeEngine();
    await pumpApp(tester, engine: engine);
    await startGame(tester);
    final before = boardPieces(tester);

    await move(tester, 'e2', 'e5');

    expect(find.byKey(const ValueKey('illegal')), findsOneWidget);
    expect(boardPieces(tester), before);
    expect(engine.requests, isEmpty);
  });

  testWidgets('MOB-01 partida: a dica desenha a seta e "Voltar" desfaz o lance e a resposta', (tester) async {
    await pumpApp(tester, engine: FakeEngine(moves: ['e7e5'], hintMove: 'g1f3'));
    await startGame(tester);
    final start = boardPieces(tester);
    await move(tester, 'e2', 'e4');

    await tapVisible(tester, find.byKey(const ValueKey('game-hint')));
    await settle(tester);
    expect(boardOf(tester).arrow, 'g1f3');

    await tapVisible(tester, find.byKey(const ValueKey('take-back')));
    await settle(tester);
    expect(boardPieces(tester), start);
  });

  testWidgets('MOB-01 partida: xeque-mate encerra com resultado, motivo e evento do contrato', (tester) async {
    final harness = await pumpApp(tester, engine: FakeEngine(moves: ['f2f3', 'g2g4']));
    await startGame(tester, color: 'Pretas');
    await move(tester, 'e7', 'e5');
    await move(tester, 'd8', 'h4');

    expect(textOf(tester, 'game-result'), 'Vitória');
    expect(textOf(tester, 'game-reason'), 'Xeque-mate');
    final finished = eventsOf(harness.api, 'game.finished').single;
    expect(violations('PawnlyEvent', finished), isEmpty);
    expect((finished['payload'] as Map)['result'], 'win');
  });

  testWidgets('MOB-01 partida: desistir pede confirmação e conta como derrota', (tester) async {
    final harness = await pumpApp(tester, engine: FakeEngine());
    await startGame(tester);

    await tapVisible(tester, find.byKey(const ValueKey('resign')));
    await settle(tester);
    expect(find.byKey(const ValueKey('resign-confirm')), findsOneWidget);
    expect(harness.api.events, isEmpty);
    await tapVisible(tester, find.byKey(const ValueKey('resign-yes')));
    await settle(tester);

    expect(textOf(tester, 'game-result'), 'Derrota');
    expect((eventsOf(harness.api, 'game.finished').single['payload'] as Map)['reason'], 'resignation');
  });

  testWidgets('MOB-01 partida: motor que falha mostra o aviso, mantém a posição e tenta de novo', (tester) async {
    final engine = FakeEngine(moves: ['e7e5'])..failure = EngineFailure.crashed;
    await pumpApp(tester, engine: engine);
    await startGame(tester);
    await move(tester, 'e2', 'e4');

    expect(find.text('O computador não respondeu'), findsOneWidget);
    expect(boardPieces(tester)['e4'], 'wp');
    engine.failure = null;
    await tapVisible(tester, find.byKey(const ValueKey('engine-retry')));
    await answer(tester);
    expect(boardPieces(tester)['e5'], 'bp');
  });

  testWidgets('MOB-01 partida: motor travado vira aviso depois do tempo limite', (tester) async {
    final engine = FakeEngine()..hang = true;
    await pumpApp(tester, engine: engine);
    await startGame(tester);
    await move(tester, 'e2', 'e4');
    await tester.pump(kEngineTimeout);
    await settle(tester);

    expect(find.byKey(const ValueKey('engine-failed')), findsOneWidget);
  });
}
