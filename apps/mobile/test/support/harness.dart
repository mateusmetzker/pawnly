import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/api/api_client.dart';
import 'package:pawnly/app.dart';
import 'package:pawnly/board/board.dart';
import 'package:pawnly/data/app_state.dart';
import 'package:pawnly/engine/fake_engine.dart';
import 'package:pawnly/pip/pip.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'fake_api.dart';

/// O instante em que os testes acontecem: segunda, 21 de dezembro de 2026, 9h30.
final DateTime testNow = DateTime(2026, 12, 21, 9, 30);

/// O que um teste precisa para conversar com o app montado.
class Harness {
  Harness(this.api, this.state, this.engine);
  final FakeApi api;
  final AppState state;
  final FakeEngine engine;
}

/// Carrega a Figtree e a Bricolage do app, para o texto dos testes ter as medidas da fonte de verdade.
Future<void> loadAppFont() async {
  const families = {
    'Figtree': ['figtree-500', 'figtree-700', 'figtree-800'],
    'Bricolage Grotesque': ['bricolage-grotesque-600', 'bricolage-grotesque-800'],
  };
  for (final MapEntry(key: family, value: files) in families.entries) {
    final loader = FontLoader(family);
    for (final file in files) {
      loader.addFont(Future.value(ByteData.sublistView(File('assets/fonts/$file.ttf').readAsBytesSync())));
    }
    await loader.load();
  }
}

/// Monta o app inteiro sobre a api falsa e o motor falso.
///
/// Com [signedIn], o aparelho já tem a sessão da Ana guardada, como depois de um login. O
/// movimento fica reduzido por padrão, para as animações em laço do Pip não segurarem o teste.
Future<Harness> pumpApp(
  WidgetTester tester, {
  FakeApi? api,
  FakeEngine? engine,
  bool signedIn = true,
  Brightness brightness = Brightness.light,
  Size size = const Size(390, 844),
  bool reduceMotion = true,
  Map<String, Object> stored = const {},
}) async {
  final fake = api ?? FakeApi();
  final motor = engine ?? FakeEngine();
  tester.view.physicalSize = size * 2;
  tester.view.devicePixelRatio = 2;
  tester.platformDispatcher.platformBrightnessTestValue = brightness;
  tester.platformDispatcher.accessibilityFeaturesTestValue = FakeAccessibilityFeatures(disableAnimations: reduceMotion);
  addTearDown(tester.view.reset);
  addTearDown(tester.platformDispatcher.clearAllTestValues);

  SharedPreferences.setMockInitialValues({
    if (signedIn) 'pawnly.session': jsonEncode(fake.sessionFor('ana@pawnly.test', 'token-ana')),
    ...stored,
  });
  final prefs = await SharedPreferences.getInstance();
  final state = AppState(
    api: ApiClient(baseUrl: FakeApi.base, httpClient: fake.client),
    prefs: prefs,
    clock: () => testNow,
    random: Random(42),
    timeZone: (_) async => 'America/Sao_Paulo',
  );
  await tester.pumpWidget(PawnlyApp(state: state, engine: motor));
  await state.restore();
  await settle(tester);
  return Harness(fake, state, motor);
}

/// Espera a tela assentar: pedidos, rotas e animações curtas.
Future<void> settle(WidgetTester tester) => tester.pumpAndSettle(const Duration(milliseconds: 50));

/// Toca numa casa do tabuleiro.
Future<void> tapSquare(WidgetTester tester, String square) async {
  await tester.tap(find.byKey(ValueKey('sq-$square')));
  await tester.pump();
}

/// Faz um lance: toca na origem e depois no destino.
Future<void> playMove(WidgetTester tester, String from, String to) async {
  await tapSquare(tester, from);
  await tapSquare(tester, to);
}

/// As peças que o tabuleiro da tela está mostrando.
Map<String, String> boardPieces(WidgetTester tester) => tester.widget<ChessBoard>(find.byType(ChessBoard)).pieces;

ChessBoard boardOf(WidgetTester tester) => tester.widget<ChessBoard>(find.byType(ChessBoard));

/// As expressões dos Pips que estão na tela.
List<PipMood> pipMoods(WidgetTester tester) => [for (final pip in tester.widgetList<Pip>(find.byType(Pip))) pip.mood];

/// Rola até o widget ficar visível e toca nele.
Future<void> tapVisible(WidgetTester tester, Finder finder) async {
  await tester.ensureVisible(finder);
  await tester.pump();
  await tester.tap(finder);
  await tester.pump();
}

/// Os eventos de um tipo que a api falsa recebeu.
List<Map<String, dynamic>> eventsOf(FakeApi api, String kind) => [
  for (final event in api.events)
    if (event['kind'] == kind) event,
];

/// Volta uma tela, como o botão de voltar do Android.
Future<void> goBack(WidgetTester tester) async {
  await tester.binding.handlePopRoute();
  await settle(tester);
}
