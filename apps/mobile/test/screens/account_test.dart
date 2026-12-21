import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/pip/pip.dart';

import '../support/fake_api.dart';
import '../support/fixtures.dart';
import '../support/harness.dart';
import '../support/schema.dart';

/// O progresso que a conta já tem, feito no site.
FakeApi webProgress() => FakeApi(
  snapshot: snapshotJson(
    streak: 12,
    best: 19,
    activeToday: true,
    activeWeekDays: 1,
    rating: 752,
    solved: 14,
    weekGain: 24,
    lessonsDone: ['o-peao'],
    openingsSeen: {
      'italiana': ['giuoco-piano', 'dois-cavalos'],
    },
    wins: 3,
    draws: 1,
    losses: 2,
  ),
);

Future<void> signInAs(WidgetTester tester, String email, String password) async {
  await tester.enterText(find.byKey(const ValueKey('email')), email);
  await tester.enterText(find.byKey(const ValueKey('password')), password);
  await tapVisible(tester, find.byKey(const ValueKey('auth-submit')));
  await settle(tester);
}

Future<void> openTab(WidgetTester tester, String tab) async {
  await tester.tap(find.byKey(ValueKey('tab-$tab')));
  await settle(tester);
}

String textOf(WidgetTester tester, String key) => tester.widget<Text>(find.byKey(ValueKey(key))).data!;

void main() {
  setUpAll(loadAppFont);

  testWidgets('MOB-02 entrar com a conta do site mostra o mesmo progresso e a mesma sequência', (tester) async {
    final harness = await pumpApp(tester, api: webProgress(), signedIn: false);
    await signInAs(tester, 'ana@pawnly.test', 'senha-da-ana');

    final login = harness.api.requestsTo('POST', '/v1/auth/login').single;
    expect(violations('LoginBody', jsonDecode(login.body)), isEmpty);
    expect(harness.api.requestsTo('POST', '/v1/sync').first.headers['authorization'], 'Bearer token-ana@pawnly.test');
    expect(textOf(tester, 'streak-count'), '12');

    await openTab(tester, 'progresso');
    expect(textOf(tester, 'streak-count'), '12');
    expect(find.text('dias seguidos · recorde 19'), findsOneWidget);
    expect(textOf(tester, 'progress-rating'), '752');
    expect(find.text('+24 na semana'), findsOneWidget);
    expect(find.text('1 de 4'), findsOneWidget);
    expect(find.textContaining('3 vitórias · 1 empate · 2 derrotas'), findsOneWidget);
    expect(textOf(tester, 'account-email'), 'ana@pawnly.test');
  });

  testWidgets('MOB-02 ao voltar para o app, o que foi feito no site aparece', (tester) async {
    final harness = await pumpApp(tester, api: webProgress());
    expect(textOf(tester, 'streak-count'), '12');

    harness.api.snapshot = snapshotJson(streak: 13, best: 19, activeToday: true);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await settle(tester);

    expect(textOf(tester, 'streak-count'), '13');
  });

  testWidgets('MOB-02 senha errada não entra e a tela diz o porquê', (tester) async {
    final harness = await pumpApp(tester, signedIn: false);
    await signInAs(tester, 'ana@pawnly.test', 'outra-senha');

    expect(find.text('E-mail ou senha incorretos'), findsOneWidget);
    expect(find.byKey(const ValueKey('auth-submit')), findsOneWidget);
    expect(harness.api.requestsTo('POST', '/v1/sync'), isEmpty);
  });

  testWidgets('MOB-02 criar conta pede os 13 anos, envia o corpo do contrato e entra', (tester) async {
    final harness = await pumpApp(tester, signedIn: false);
    await tapVisible(tester, find.byKey(const ValueKey('auth-toggle')));
    await settle(tester);
    await signInAs(tester, 'nova@pawnly.test', 'senha-nova-1');
    expect(find.text('Para criar a conta, marque "Tenho 13 anos ou mais".'), findsOneWidget);
    expect(harness.api.requestsTo('POST', '/v1/auth/signup'), isEmpty);

    await tapVisible(tester, find.bySemanticsLabel('Tenho 13 anos ou mais'));
    await tapVisible(tester, find.byKey(const ValueKey('auth-submit')));
    await settle(tester);

    final signup = harness.api.requestsTo('POST', '/v1/auth/signup').single;
    expect(violations('SignupBody', jsonDecode(signup.body)), isEmpty);
    expect(find.byKey(const ValueKey('tab-progresso')), findsOneWidget);
  });

  testWidgets('MOB-02 o app só tem e-mail e senha: sem botão do Google e sem modo convidado', (tester) async {
    await pumpApp(tester, signedIn: false);

    expect(find.byKey(const ValueKey('email')), findsOneWidget);
    expect(find.byKey(const ValueKey('password')), findsOneWidget);
    expect(find.textContaining('Google'), findsNothing);
    expect(find.textContaining('convidado'), findsNothing);
    expect(find.byKey(const ValueKey('tab-inicio')), findsNothing);
  });

  testWidgets('MOB-02 sessão vencida volta para a entrada e o que esperava sai quando a pessoa entra de novo', (tester) async {
    final harness = await pumpApp(tester);
    harness.api.offline = true;
    await harness.state.record('lesson.step_done', {'lessonId': 'o-peao', 'step': 0});
    await settle(tester);
    harness.api
      ..offline = false
      ..sessionRevoked = true;
    await harness.state.sync();
    await settle(tester);

    expect(find.textContaining('Sua sessão terminou'), findsOneWidget);
    expect(harness.api.events, isEmpty);

    harness.api.sessionRevoked = false;
    await signInAs(tester, 'ana@pawnly.test', 'senha-da-ana');
    expect(harness.api.events, hasLength(1));
    expect(harness.state.pendingCount, 0);
  });

  testWidgets('MOB-01 progresso: conta nova mostra o Pip, o porquê e a primeira lição', (tester) async {
    await pumpApp(tester);
    await openTab(tester, 'progresso');

    expect(find.byType(PipEmpty), findsOneWidget);
    expect(find.text('Ainda não tem nada por aqui, e o primeiro lance é sempre o mais fácil.'), findsOneWidget);
    await tapVisible(tester, find.byKey(const ValueKey('first-lesson')));
    await settle(tester);
    expect(find.text('Passo 1 de 3'), findsOneWidget);
  });

  testWidgets('MOB-01 progresso: sequência viva sem atividade hoje mostra o Pip sono, sem culpa nem pressa', (tester) async {
    await pumpApp(tester, api: FakeApi(snapshot: snapshotJson(streak: 4)));
    await openTab(tester, 'progresso');

    final sleepy = tester.widget<PipSay>(find.byKey(const ValueKey('sleepy-pip')));
    expect(sleepy.mood, PipMood.sono);
    expect(sleepy.text, isNot(contains('perder')));
  });

  testWidgets('MOB-01 sair com atividade não enviada avisa antes de apagar', (tester) async {
    final harness = await pumpApp(tester);
    harness.api.offline = true;
    await harness.state.record('lesson.step_done', {'lessonId': 'o-peao', 'step': 0});
    await openTab(tester, 'progresso');

    await tapVisible(tester, find.byKey(const ValueKey('signout')));
    await settle(tester);
    expect(find.byKey(const ValueKey('signout-warning')), findsOneWidget);
    expect(harness.state.pendingCount, 1);

    await tapVisible(tester, find.byKey(const ValueKey('signout-anyway')));
    await settle(tester);
    expect(find.byKey(const ValueKey('auth-submit')), findsOneWidget);
    expect(harness.state.prefs.getKeys().where((key) => key.contains('outbox')), isEmpty);
  });
}
