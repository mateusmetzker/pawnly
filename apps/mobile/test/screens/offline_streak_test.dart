import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../support/fake_api.dart';
import '../support/fixtures.dart';
import '../support/harness.dart';

/// Abre o app sem rede, com o snapshot que ficou guardado no aparelho. Hoje é 2026-12-21.
Future<Harness> openOffline(WidgetTester tester, Map<String, dynamic> cached) => pumpApp(
  tester,
  api: FakeApi()..offline = true,
  stored: {'pawnly.snapshot.${FakeApi.userIdOf('ana@pawnly.test')}': jsonEncode(cached)},
);

String shownStreak(WidgetTester tester) => tester.widget<Text>(find.byKey(const ValueKey('streak-count'))).data!;

void main() {
  setUpAll(loadAppFont);

  testWidgets('PRG-03 sem rede, depois de dias sem atividade a sequência guardada aparece zerada', (tester) async {
    final harness = await openOffline(
      tester,
      snapshotJson(today: '2026-12-10', streak: 12, activeToday: true, activeWeekDays: 4),
    );

    expect(shownStreak(tester), '0');
    final shown = harness.state.snapshot!;
    expect(shown.today, '2026-12-21');
    expect(shown.activeToday, isFalse);
    expect(shown.week.map((day) => day.active), everyElement(isFalse));
    expect(shown.week.singleWhere((day) => day.today).date, '2026-12-21');
    expect(shown.calendar, hasLength(35));
    expect(shown.calendar.last.date, '2026-12-21');
  });

  testWidgets('PRG-03 sem rede, um dia inteiro sem atividade já zera', (tester) async {
    await openOffline(tester, snapshotJson(today: '2026-12-19', streak: 3, activeToday: true));

    expect(shownStreak(tester), '0');
  });

  testWidgets('PRG-03 sem rede, com atividade ontem a sequência continua e hoje ainda não conta', (tester) async {
    final harness = await openOffline(tester, snapshotJson(today: '2026-12-20', streak: 3, activeToday: true));

    expect(shownStreak(tester), '3');
    expect(harness.state.snapshot!.activeToday, isFalse);
  });

  testWidgets('PRG-03 sem rede, a atividade de hoje que espera a fila não deixa a sequência zerada', (tester) async {
    final harness = await openOffline(tester, snapshotJson(today: '2026-12-10', streak: 12, activeToday: true));

    await harness.state.record('lesson.completed', {'lessonId': 'o-peao'});
    await settle(tester);

    expect(shownStreak(tester), '1');
    expect(harness.state.snapshot!.activeToday, isTrue);
  });
}
