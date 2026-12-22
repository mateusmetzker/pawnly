import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/engine/fake_engine.dart';
import 'package:pawnly/theme/tokens.dart';
import 'package:pawnly/ui/kit.dart';
import 'package:pawnly/ui/theme.dart';

import '../support/fake_api.dart';
import '../support/fixtures.dart';
import '../support/harness.dart';

/// Onde as capturas ficam: `apps/mobile/build/telas/`, ou a pasta de PAWNLY_SHOTS_DIR.
final String shotsDir = Platform.environment['PAWNLY_SHOTS_DIR'] ?? '${Directory.current.path}/build/telas';

/// Captura a tela como está (claro ou escuro) num PNG, para a conferência visual contra o
/// protótipo. A tela precisa ter desenhado sem erro de layout.
Future<void> shoot(WidgetTester tester, String name) async {
  expect(tester.takeException(), isNull, reason: 'a tela $name desenhou com erro');
  final theme = tester.platformDispatcher.platformBrightness == Brightness.dark ? 'escuro' : 'claro';
  final file = File('$shotsDir/$name-$theme.png');
  await expectLater(find.byType(MaterialApp), matchesGoldenFile(file.uri));
  expect(file.existsSync(), isTrue);
  expect(file.lengthSync(), greaterThan(10000), reason: 'captura vazia: $name');
}

/// Um progresso de quem já usa o app há um tempo, como nas telas do protótipo.
FakeApi busyApi() => FakeApi(
  snapshot: snapshotJson(
    streak: 12,
    best: 19,
    activeWeekDays: 0,
    rating: 640,
    solved: 14,
    weekGain: 12,
    lessonsDone: ['o-peao'],
    lessonSteps: {'o-cavalo': 1},
    openingsSeen: {
      'italiana': ['giuoco-piano'],
    },
    wins: 3,
    draws: 1,
    losses: 2,
  ),
);

void main() {
  setUpAll(() async {
    await loadAppFont();
    Directory(shotsDir).createSync(recursive: true);
  });

  // Cada captura é escrita de novo a cada rodada: o arquivo é evidência, não gabarito.
  setUp(() => autoUpdateGoldenFiles = true);
  tearDown(() => autoUpdateGoldenFiles = false);

  for (final brightness in Brightness.values) {
    final theme = brightness == Brightness.dark ? 'escuro' : 'claro';

    testWidgets('MOB-03 as telas principais desenham no tema $theme com os tokens do design system', (tester) async {
      debugDisableShadows = false;
      try {
        final engine = FakeEngine(moves: ['e7e5', 'b8c6'], hintMove: 'g1f3');
        final harness = await pumpApp(tester, api: busyApi(), engine: engine, brightness: brightness);

        // O tema segue o sistema: o chão e a tinta são os dos tokens daquele tema.
        final tokens = brightness == Brightness.dark ? PawnlyTokens.darkTheme : PawnlyTokens.light;
        final context = tester.element(find.byType(ShellBackground).first);
        expect(context.tk.appBg, tokens.appBg);
        expect(context.tk.ink, tokens.ink);
        expect(tester.widget<ColoredBox>(find.descendant(of: find.byType(ShellBackground).first, matching: find.byType(ColoredBox)).first).color, tokens.appBg);
        expect(DefaultTextStyle.of(context).style.fontFamily, kFontFamily);

        await shoot(tester, '01-inicio');

        await tester.tap(find.byKey(const ValueKey('tab-trilha')));
        await settle(tester);
        await shoot(tester, '02-trilha');

        await tester.tap(find.byKey(const ValueKey('lesson-o-cavalo')));
        await settle(tester);
        await shoot(tester, '03-licao');
        await playMove(tester, 'e4', 'e3');
        await settle(tester);
        await shoot(tester, '04-licao-dica');
        await goBack(tester);

        await tester.tap(find.byKey(const ValueKey('tab-treinar')));
        await settle(tester);
        await shoot(tester, '05-treinar');

        await tester.tap(find.byKey(const ValueKey('train-puzzles')));
        await settle(tester);
        await shoot(tester, '06-quebra-cabeca');
        await playMove(tester, 'a1', 'a7');
        await settle(tester);
        await shoot(tester, '07-quebra-cabeca-errou');
        harness.api.onSync = (_) => snapshotJson(
          streak: 13,
          best: 19,
          activeToday: true,
          activeWeekDays: 1,
          rating: 652,
          solved: 15,
          weekGain: 24,
          lastPuzzle: {'puzzleId': 'pz-1', 'delta': 12},
          solvedIds: ['pz-1'],
          lessonsDone: ['o-peao'],
        );
        await playMove(tester, 'a1', 'a8');
        await settle(tester);
        await shoot(tester, '08-quebra-cabeca-resolvido');
        await goBack(tester);

        await tester.tap(find.byKey(const ValueKey('train-openings')));
        await settle(tester);
        await shoot(tester, '09-aberturas');
        await tester.tap(find.byKey(const ValueKey('opening-italiana')));
        await settle(tester);
        await shoot(tester, '09b-abertura-aula');
        await tapVisible(tester, find.byKey(const ValueKey('skip-lesson')));
        await settle(tester);
        await playMove(tester, 'e2', 'e4');
        await tester.pump(const Duration(seconds: 1));
        await playMove(tester, 'g1', 'f3');
        await tester.pump(const Duration(seconds: 1));
        await settle(tester);
        await shoot(tester, '10-abertura-treino');
        await playMove(tester, 'd2', 'd4');
        await settle(tester);
        await shoot(tester, '11-abertura-fora-do-livro');
        await goBack(tester);
        await goBack(tester);

        await tester.tap(find.byKey(const ValueKey('train-game')));
        await settle(tester);
        await shoot(tester, '12-partida-comeco');
        await tapVisible(tester, find.byKey(const ValueKey('start-game')));
        await settle(tester);
        await playMove(tester, 'e2', 'e4');
        await tester.pump(const Duration(seconds: 1));
        await settle(tester);
        await playMove(tester, 'g1', 'f3');
        await tester.pump(const Duration(seconds: 1));
        await settle(tester);
        await shoot(tester, '13-partida');
        await goBack(tester);

        await tester.tap(find.byKey(const ValueKey('tab-progresso')));
        await settle(tester);
        await shoot(tester, '14-progresso');
      } finally {
        debugDisableShadows = true;
      }
    });

    testWidgets('MOB-03 entrar e a conta nova desenham no tema $theme', (tester) async {
      debugDisableShadows = false;
      try {
        await pumpApp(tester, signedIn: false, brightness: brightness);
        await shoot(tester, '15-entrar');
        await tester.tap(find.byKey(const ValueKey('auth-toggle')));
        await settle(tester);
        await shoot(tester, '16-criar-conta');

        await tester.enterText(find.byKey(const ValueKey('email')), 'nova@pawnly.test');
        await tester.enterText(find.byKey(const ValueKey('password')), 'senha-nova-1');
        await tester.tap(find.bySemanticsLabel('Tenho 13 anos ou mais'));
        await tapVisible(tester, find.byKey(const ValueKey('auth-submit')));
        await settle(tester);
        await tester.tap(find.byKey(const ValueKey('tab-progresso')));
        await settle(tester);
        await shoot(tester, '17-progresso-conta-nova');
      } finally {
        debugDisableShadows = true;
      }
    });
  }
}
