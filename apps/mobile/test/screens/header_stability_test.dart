import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/board/board.dart';
import 'package:pawnly/engine/fake_engine.dart';
import 'package:pawnly/ui/kit.dart';

import '../support/harness.dart';
import 'game_test.dart' show answer, startGame;

/// O selo do topo muda a cada lance; nada abaixo do cabeçalho pode sair do lugar.
void main() {
  setUpAll(loadAppFont);

  for (final width in [320.0, 360.0, 390.0, 430.0]) {
    for (final scale in [1.0, 1.15, 1.3]) {
      testWidgets('partida ${width.toInt()} dp, fonte $scale: o tabuleiro e os botões não se mexem', (tester) async {
        tester.platformDispatcher.textScaleFactorTestValue = scale;
        await pumpApp(tester, size: Size(width, 844), engine: FakeEngine(moves: ['e7e5']));
        await startGame(tester);

        // medidas em relação ao cabeçalho, que não depende da rolagem
        (double, double, double) measure() {
          final header = tester.getRect(find.byType(AppHeader));
          final board = tester.getRect(find.byType(BoardFrame));
          return (
            header.height,
            board.top - header.top,
            // a lista de lances pode crescer; o resto entre o tabuleiro e os botões, não
            tester.getRect(find.byKey(const ValueKey('game-hint'))).top -
                board.bottom -
                tester.getSize(find.byType(MoveList)).height,
          );
        }

        await tester.ensureVisible(find.byKey(const ValueKey('sq-e2')));
        await settle(tester);
        final yourTurn = measure();
        await playMove(tester, 'e2', 'e4');
        await tester.pump(const Duration(milliseconds: 100));
        final thinking = measure();
        await answer(tester);
        final again = measure();

        expect(thinking, yourTurn, reason: '(altura do cabeçalho, topo do tabuleiro, vão até os botões) pensando');
        expect(again, yourTurn, reason: 'de volta à sua vez');
      });
    }
  }
}
