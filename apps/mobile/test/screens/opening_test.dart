import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/pip/pip.dart';

import '../support/harness.dart';
import '../support/schema.dart';

Future<void> openOpening(WidgetTester tester, String id) async {
  await tester.tap(find.byKey(const ValueKey('tab-treinar')));
  await settle(tester);
  await tester.tap(find.byKey(const ValueKey('train-openings')));
  await settle(tester);
  await tester.tap(find.byKey(ValueKey('opening-$id')));
  await settle(tester);
  await skipLesson(tester);
}

/// A aula vem antes do treino (AB-12): o teste do treino pula por ela.
Future<void> skipLesson(WidgetTester tester) async {
  await tapVisible(tester, find.byKey(const ValueKey('skip-lesson')));
  await settle(tester);
}

Future<void> chooseVariation(WidgetTester tester, String id) async {
  await tapVisible(tester, find.byKey(const ValueKey('choose-variation')));
  await settle(tester);
  await tapVisible(tester, find.byKey(ValueKey('variation-$id')));
  await settle(tester);
  await skipLesson(tester);
}

/// O lance da pessoa e a resposta da CPU.
Future<void> bookMove(WidgetTester tester, String from, String to) async {
  await playMove(tester, from, to);
  await tester.pump(const Duration(seconds: 1));
  await settle(tester);
}

void main() {
  setUpAll(loadAppFont);

  testWidgets('MOB-01 aberturas: a CPU sorteia a variação e o Pip diz qual é', (tester) async {
    final harness = await pumpApp(tester);
    await openOpening(tester, 'italiana');

    final started = eventsOf(harness.api, 'opening.training_started').single;
    expect(violations('PawnlyEvent', started), isEmpty);
    final drawn = (started['payload'] as Map)['variationId'] as String;
    const names = {'giuoco-piano': 'Giuoco Piano', 'dois-cavalos': 'Dois Cavalos', 'hungara': 'Defesa Húngara'};
    final pip = tester.widget<PipSay>(find.byKey(const ValueKey('opening-pip')));
    expect(pip.mood, PipMood.pensando);
    expect(pip.text, startsWith('Variação sorteada: ${names[drawn]}'));
  });

  testWidgets('MOB-01 aberturas: lance fora do livro para o treino, mostra o do livro e deixa desfazer', (tester) async {
    await pumpApp(tester);
    await openOpening(tester, 'italiana');
    final before = boardPieces(tester);

    await playMove(tester, 'd2', 'd4');
    await settle(tester);
    expect(find.byKey(const ValueKey('off-book')), findsOneWidget);
    expect(find.textContaining('No livro: 1. e4.', findRichText: true), findsOneWidget);

    await tapVisible(tester, find.text('Desfazer'));
    await settle(tester);
    expect(find.byKey(const ValueKey('off-book')), findsNothing);
    expect(boardPieces(tester), before);
  });

  testWidgets('MOB-01 aberturas: a linha inteira mostra o resumo e conta a variação como vista', (tester) async {
    final harness = await pumpApp(tester);
    await openOpening(tester, 'italiana');
    await chooseVariation(tester, 'giuoco-piano');

    for (final (from, to) in const [('e2', 'e4'), ('g1', 'f3'), ('f1', 'c4'), ('c2', 'c3')]) {
      await bookMove(tester, from, to);
    }

    expect(find.byKey(const ValueKey('line-done')), findsOneWidget);
    expect(find.text('Ideias principais'), findsOneWidget);
    final done = eventsOf(harness.api, 'opening.line_completed').single;
    expect(violations('PawnlyEvent', done), isEmpty);
    expect(done['payload'], {'openingId': 'italiana', 'variationId': 'giuoco-piano'});
  });

  testWidgets('MOB-01 aberturas: nas Pretas a CPU joga primeiro', (tester) async {
    await pumpApp(tester);
    await openOpening(tester, 'caro-kann');
    await tester.pump(const Duration(seconds: 1));
    await settle(tester);

    expect(boardPieces(tester)['e4'], 'wp');
    expect(boardOf(tester).orientation, 'black');
  });
}
