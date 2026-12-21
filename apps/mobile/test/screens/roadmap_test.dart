import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/api/models.dart';
import 'package:pawnly/rules/roadmap.dart';

import '../support/fake_api.dart';
import '../support/harness.dart';
import '../support/repo.dart';
import '../support/schema.dart';

Future<void> openRoadmap(WidgetTester tester) async {
  await tapVisible(tester, find.byKey(const ValueKey('home-roadmap')));
  await settle(tester);
}

String where(WidgetTester tester) => tester.widget<Text>(find.byKey(const ValueKey('roadmap-where'))).data!;

void main() {
  setUpAll(loadAppFont);

  final fixture = (readRepoJson('packages/core/src/progress/roadmap-cases.json') as Map).cast<String, dynamic>();
  for (final raw in fixture['cases'] as List) {
    final item = (raw as Map).cast<String, dynamic>();
    test('RGM-04 RGM-05 paridade: ${item['name']}', () {
      final progress = roadmapProgress(
        Roadmap.fromJson((fixture['roadmap'] as Map).cast<String, dynamic>()),
        (
          lessons: item['lessons'] as int,
          puzzles: 0,
          puzzleRating: 600,
          openings: 0,
          gameWins: item['wins'] as int,
        ),
        {...(item['marked'] as List).cast<String>()},
        item['rating'] as int?,
      );
      expect(progress.current, item['current']);
      expect([for (final phase in progress.phases) phase.done], item['done']);
    });
  }

  testWidgets('RGM-07 RGM-03 o Início leva ao roteiro, com a fase, o aviso e os critérios de GM', (tester) async {
    await pumpApp(tester);
    await openRoadmap(tester);
    expect(where(tester), 'Fase 1 de 8 · Primeiros passos');
    expect(find.textContaining('não garante título'), findsOneWidget);
    expect(find.text('O que a FIDE exige para o título de GM'), findsOneWidget);
    expect(find.byKey(const ValueKey('roadmap-phase-grande-mestre')), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('RGM-06 marcar meta e informar rating viram eventos do contrato e mudam a tela', (tester) async {
    // Como o servidor de verdade, a api falsa devolve no snapshot o que os eventos marcaram.
    final api = FakeApi();
    final goals = <String>{};
    int? rating;
    api.onSync = (fresh) {
      for (final event in fresh) {
        final payload = event['payload'] as Map;
        if (event['kind'] == 'roadmap.goal_marked') goals.add(payload['goalId'] as String);
        if (event['kind'] == 'roadmap.rating_set') rating = payload['rating'] as int;
      }
      return {
        ...api.snapshot,
        'roadmap': {'goals': goals.toList(), 'rating': rating},
      };
    };
    final harness = await pumpApp(tester, api: api);
    await openRoadmap(tester);
    await tapVisible(tester, find.text('Terminar 3 partidas seguidas sem deixar peça de graça'));
    await settle(tester);
    final marked = eventsOf(harness.api, 'roadmap.goal_marked').single;
    expect(violations('PawnlyEvent', marked), isEmpty);
    expect(marked['payload'], {'goalId': 'p1-pecas', 'done': true});

    await tester.enterText(
      find.descendant(of: find.byKey(const ValueKey('roadmap-rating')), matching: find.byType(TextField)),
      '1650',
    );
    // O foco no campo rola a tela; só depois de assentar o botão está no lugar.
    await settle(tester);
    await tapVisible(tester, find.byKey(const ValueKey('roadmap-save')));
    await settle(tester);
    expect(where(tester), 'Fase 4 de 8 · Rumo aos 2000');
    expect(violations('PawnlyEvent', eventsOf(harness.api, 'roadmap.rating_set').single), isEmpty);
  });

  testWidgets('RGM-08 sem rede o roteiro já carregado abre, e a meta marcada aparece na hora', (tester) async {
    final harness = await pumpApp(tester);
    harness.api.offline = true;
    harness.state.content.forget();
    await openRoadmap(tester);
    expect(where(tester), 'Fase 1 de 8 · Primeiros passos');
    await tapVisible(tester, find.text('Terminar 3 partidas seguidas sem deixar peça de graça'));
    await settle(tester);
    expect(harness.state.roadmapMarks.goals, {'p1-pecas'});
    expect(harness.state.pendingCount, 1);
  });
}
