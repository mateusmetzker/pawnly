import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/board/move_sound.dart';
import 'package:pawnly/engine/fake_engine.dart';
import 'package:pawnly/rules/position.dart';
import 'package:pawnly/ui/sound.dart';

import '../support/harness.dart';
import 'game_test.dart' show move, startGame;
import 'lesson_test.dart' show openLesson, openTrail, solveLesson;
import 'puzzle_test.dart' show openPuzzle;

void main() {
  final heard = <GameSound>[];
  setUpAll(loadAppFont);
  setUp(() {
    heard.clear();
    pieceSoundPlayer = heard.add;
  });
  tearDown(() {
    pieceSoundPlayer = null;
    pieceSounds = true;
  });

  test('SOM-03 um som por lance: xeque > promoção > roque > captura > lance', () {
    GameSound of(String fen, String uci) {
      final before = Position.tryFen(fen)!;
      return moveSound(before.pieces, before.play(uci)!.position.pieces, uci);
    }

    const cases = [
      (GameSound.lance, '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', 'e2e4'),
      (GameSound.captura, '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'e4d5'),
      (GameSound.captura, '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'e5d6'),
      (GameSound.roque, '4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'e1g1'),
      (GameSound.roque, 'r3k3/8/8/8/8/8/8/4K3 b q - 0 1', 'e8c8'),
      (GameSound.promocao, '8/4P1k1/8/8/8/8/8/4K3 w - - 0 1', 'e7e8q'),
      (GameSound.xeque, 'k7/4P3/8/8/8/8/8/4K3 w - - 0 1', 'e7e8q'),
      (GameSound.xeque, '5k2/8/8/8/8/8/8/4K2R w K - 0 1', 'e1g1'),
      (GameSound.xeque, '4k3/8/8/8/8/8/3p4/R5K1 b - - 0 1', 'd2d1q'),
      (GameSound.xeque, '3rk3/8/8/8/8/8/8/3QK3 w - - 0 1', 'd1d8'),
      (GameSound.xeque, '4k3/8/8/3N4/8/8/8/4K3 w - - 0 1', 'd5f6'),
      (GameSound.xeque, '4k3/8/3P4/8/8/8/8/4K3 w - - 0 1', 'd6d7'),
      (GameSound.xeque, '4k3/8/8/8/8/8/8/4KB2 w - - 0 1', 'f1b5'),
      (GameSound.xeque, '4k3/8/8/8/4B3/8/8/K3R3 w - - 0 1', 'e4b1'),
      (GameSound.lance, '4k3/4p3/8/8/8/8/8/K6R w - - 0 1', 'h1e1'),
    ];
    for (final (expected, fen, uci) in cases) {
      expect(of(fen, uci), expected, reason: '$fen $uci');
    }
  });

  test('SOM-02 os dez sons vão no APK, e o resultado escolhe o som do fim', () {
    expect(GameSound.values, hasLength(10));
    for (final sound in GameSound.values) {
      expect(File('assets/sounds/${sound.name}.wav').lengthSync(), greaterThan(1000), reason: sound.name);
    }
    expect([resultSound('win'), resultSound('loss'), resultSound('draw')], [
      GameSound.vitoria,
      GameSound.derrota,
      GameSound.empate,
    ]);
  });

  testWidgets('SOM-04 partida: início, um som por lance, ilegal e derrota no lugar do mate', (tester) async {
    await pumpApp(tester, engine: FakeEngine(moves: ['e7e5', 'd8h4']));
    await startGame(tester);
    await move(tester, 'f2', 'f5');
    await move(tester, 'f2', 'f3');
    await move(tester, 'g2', 'g4');

    expect(find.byKey(const ValueKey('game-result')), findsOneWidget);
    expect(heard, [GameSound.inicio, GameSound.ilegal, GameSound.lance, GameSound.lance, GameSound.lance, GameSound.derrota]);
  });

  testWidgets('SOM-04 partida: desistir toca a derrota', (tester) async {
    await pumpApp(tester, engine: FakeEngine(moves: ['e7e5']));
    await startGame(tester);
    await tapVisible(tester, find.byKey(const ValueKey('resign')));
    await tapVisible(tester, find.byKey(const ValueKey('resign-yes')));
    expect(heard, [GameSound.inicio, GameSound.derrota]);
  });

  testWidgets('SOM-05 quebra-cabeça: início e, resolvido, só a vitória', (tester) async {
    await pumpApp(tester);
    await openPuzzle(tester);
    await playMove(tester, 'a1', 'a8');
    await settle(tester);
    expect(heard, [GameSound.inicio, GameSound.vitoria]);
  });

  testWidgets('SOM-05 lição: o som de cada passo e a vitória no lance que a conclui', (tester) async {
    await pumpApp(tester);
    await openTrail(tester);
    await openLesson(tester, 'o-peao');
    await solveLesson(tester);
    expect(heard, [GameSound.lance, GameSound.lance, GameSound.vitoria]);
  });

  testWidgets('CLB-02 com o som das peças desligado nada toca', (tester) async {
    await pumpApp(tester, engine: FakeEngine(moves: ['e7e5']));
    pieceSounds = false;
    await startGame(tester);
    await move(tester, 'e2', 'e4');
    expect(heard, isEmpty);
  });
}
