import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/api/api_client.dart';
import 'package:pawnly/data/app_state.dart';
import 'package:pawnly/pip/pip.dart';

import '../support/fake_api.dart';
import '../support/harness.dart';
import '../support/schema.dart';

/// Faz o lance do passo e espera o avanço.
Future<void> solveStep(WidgetTester tester, String from, String to) async {
  await playMove(tester, from, to);
  await tester.pump(const Duration(seconds: 1));
  await settle(tester);
}

Future<void> solveLesson(WidgetTester tester) async {
  await solveStep(tester, 'e2', 'e4');
  await solveStep(tester, 'e4', 'e5');
  await solveStep(tester, 'e4', 'd5');
}

Future<void> openTrail(WidgetTester tester) async {
  await tester.tap(find.byKey(const ValueKey('tab-trilha')));
  await settle(tester);
}

Future<void> openLesson(WidgetTester tester, String id) async {
  await tapVisible(tester, find.byKey(ValueKey('lesson-$id')));
  await settle(tester);
}

void main() {
  setUpAll(loadAppFont);

  testWidgets('MOB-01 lições: lance errado volta a peça e mostra a dica com o Pip pensando', (tester) async {
    final harness = await pumpApp(tester);
    await openTrail(tester);
    await openLesson(tester, 'o-peao');
    final before = boardPieces(tester);

    await playMove(tester, 'e2', 'e3');
    await settle(tester);

    expect(boardPieces(tester), before);
    expect(tester.widget<PipSay>(find.byKey(const ValueKey('lesson-pip-hint'))).mood, PipMood.pensando);
    expect(find.text('Passo 1 de 3'), findsOneWidget);
    expect(harness.api.events, isEmpty);
  });

  testWidgets('MOB-01 lições: os três passos concluem a lição, enviam os eventos do contrato e liberam a próxima', (tester) async {
    final harness = await pumpApp(tester);
    await openTrail(tester);
    await openLesson(tester, 'o-peao');
    await solveLesson(tester);

    expect(tester.widget<PipSay>(find.byKey(const ValueKey('lesson-done-pip'))).mood, PipMood.feliz);
    expect(eventsOf(harness.api, 'lesson.step_done'), hasLength(3));
    expect(eventsOf(harness.api, 'lesson.completed'), hasLength(1));
    for (final event in harness.api.events) {
      expect(violations('PawnlyEvent', event), isEmpty);
    }
    for (final body in harness.api.syncBodies) {
      expect(violations('SyncBody', body), isEmpty);
    }
    expect(find.byKey(const ValueKey('next-lesson')), findsOneWidget);
  });

  testWidgets('MOB-01 lições: sem rede a conclusão fica no aparelho, a próxima abre e tudo vai depois, sem repetir', (tester) async {
    final harness = await pumpApp(tester);
    await openTrail(tester);
    // A lição seguinte já foi aberta antes: sem rede, ela abre da cópia do aparelho.
    await openLesson(tester, 'o-peao');
    harness.api.offline = true;
    await solveLesson(tester);

    expect(harness.state.pendingCount, 4);
    expect(find.textContaining('Guardada no aparelho'), findsOneWidget);
    final trail = await harness.state.content.trail();
    final items = harness.state.lessonItems(trail);
    expect(items['o-peao']!.done, isTrue);
    expect(items['o-cavalo']!.state, 'available');

    // A fila sobrevive a fechar o app: um estado novo sobre o mesmo aparelho a encontra.
    final reopened = AppState(
      api: ApiClient(baseUrl: FakeApi.base, httpClient: harness.api.client),
      prefs: harness.state.prefs,
      timeZone: (_) async => 'America/Sao_Paulo',
    );
    await reopened.restore();
    expect(reopened.pendingCount, 4);

    // A primeira resposta se perde: o app reenvia e o servidor não conta duas vezes.
    harness.api
      ..offline = false
      ..lostSyncResponses = 1;
    await harness.state.sync();
    expect(harness.state.pendingCount, 4);
    await harness.state.sync();
    await settle(tester);
    expect(harness.state.pendingCount, 0);
    expect(harness.api.events, hasLength(4));
  });

  testWidgets('MOB-01 lições: a lição bloqueada diz qual vem antes', (tester) async {
    await pumpApp(tester);
    await openTrail(tester);
    await openLesson(tester, 'o-xeque');

    expect(find.text('Antes desta lição vem "O cavalo". Vamos por ela?'), findsOneWidget);
  });

  testWidgets('MOB-01 as cinco áreas têm entrada: lições, quebra-cabeças, aberturas, partida e progresso', (tester) async {
    await pumpApp(tester);
    for (final key in ['home-lesson', 'home-puzzle', 'home-opening', 'home-game']) {
      expect(find.byKey(ValueKey(key)), findsOneWidget, reason: key);
    }
    await tester.tap(find.byKey(const ValueKey('tab-treinar')));
    await settle(tester);
    for (final key in ['train-puzzles', 'train-openings', 'train-game', 'tab-progresso', 'tab-trilha']) {
      expect(find.byKey(ValueKey(key)), findsOneWidget, reason: key);
    }
  });
}
