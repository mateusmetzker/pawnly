import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/aula/meios.dart';
import 'package:pawnly/aula/palco.dart';
import 'package:pawnly/rules/opening_lesson.dart';
import 'package:pawnly/api/models.dart';

import '../support/fake_voz.dart';
import '../support/fixtures.dart';
import '../support/harness.dart';

final _italiana = Opening.fromJson(italianJson);
final _giuoco = _italiana.variations.first;
final _passos = montarAulaDeAbertura(_giuoco)!;

late FakeVoz voz;

Future<Harness> _abrir(WidgetTester tester, {bool semVoz = false}) async {
  final antes = aulaMeios;
  voz = FakeVoz(semVoz: semVoz);
  aulaMeios = voz;
  addTearDown(() => aulaMeios = antes);
  final harness = await pumpApp(tester);
  await tester.tap(find.byKey(const ValueKey('tab-treinar')));
  await settle(tester);
  await tester.tap(find.byKey(const ValueKey('train-openings')));
  await settle(tester);
  await tester.tap(find.byKey(const ValueKey('opening-italiana')));
  await settle(tester);
  return harness;
}

/// Escolhe a variação na aula, para o teste saber a linha.
Future<void> _escolher(WidgetTester tester, String id) async {
  await tapVisible(tester, find.byKey(const ValueKey('choose-variation')));
  await settle(tester);
  await tapVisible(tester, find.byKey(ValueKey('variation-$id')));
  await settle(tester);
}

Future<void> _tocar(WidgetTester tester, String label) async {
  await tapVisible(tester, find.text(label));
  await settle(tester);
}

/// O áudio da fala atual acaba e a fila anda.
Future<void> _acabar(WidgetTester tester) async {
  voz.tocadores.last.acabar();
  await tester.pump(const Duration(milliseconds: 400));
  await settle(tester);
}

String _legenda(WidgetTester tester) =>
    tester.widget<Text>(find.byKey(const ValueKey('aula-legenda'))).textSpan!.toPlainText().trim();

String? _seta(WidgetTester tester) => tester.widget<PalcoDaAula>(find.byType(PalcoDaAula)).fixo?.seta;

void main() {
  setUpAll(loadAppFont);

  testWidgets('AB-12 abrir a abertura mostra a aula sem gravar treino, e pular treina a mesma variação', (tester) async {
    final harness = await _abrir(tester);
    expect(find.byKey(const ValueKey('skip-lesson')), findsOneWidget);
    expect(find.byKey(const ValueKey('choose-variation')), findsOneWidget);
    expect(find.byKey(const ValueKey('train-this')), findsNothing);
    expect(eventsOf(harness.api, 'opening.training_started'), isEmpty);
    final sorteada = _italiana.variations.singleWhere((v) => v.aula.abre.voz == voz.tocadores.last.voz);
    expect(_legenda(tester), sorteada.aula.abre.texto);

    await tapVisible(tester, find.byKey(const ValueKey('skip-lesson')));
    await settle(tester);
    final started = eventsOf(harness.api, 'opening.training_started').single;
    expect((started['payload'] as Map)['variationId'], sorteada.id);
    expect(find.byKey(const ValueKey('opening-pip')), findsOneWidget);
  });

  testWidgets('AB-13 AB-14 um lance por fala com tabuleiro, seta e porquê; depois as ideias e o treino', (tester) async {
    final harness = await _abrir(tester);
    await _escolher(tester, 'giuoco-piano');
    expect(boardPieces(tester)['e2'], 'wp');
    expect(_seta(tester), isNull);

    await _acabar(tester);
    expect(_legenda(tester), _giuoco.line[0].why);
    expect(boardPieces(tester)['e4'], 'wp');
    expect(_seta(tester), 'e2e4');
    await _acabar(tester);
    expect(_legenda(tester), _giuoco.line[1].why);
    expect(boardPieces(tester)['e5'], 'bp');
    expect(_seta(tester), 'e7e5');

    for (var i = 2; i <= _giuoco.line.length; i++) {
      expect(find.byKey(const ValueKey('train-this')), findsNothing);
      await _acabar(tester);
    }
    expect(_legenda(tester), _giuoco.aula.ideias[0].texto);
    await _acabar(tester);
    expect(_legenda(tester), _giuoco.aula.ideias[1].texto);

    await tapVisible(tester, find.byKey(const ValueKey('train-this')));
    await settle(tester);
    expect((eventsOf(harness.api, 'opening.training_started').single['payload'] as Map)['variationId'], 'giuoco-piano');
    expect(boardPieces(tester)['e2'], 'wp');
  });

  testWidgets('AB-15 pausar para, repetir rediz, voltar e avançar um lance levam o tabuleiro junto', (tester) async {
    await _abrir(tester);
    await _escolher(tester, 'giuoco-piano');
    await _tocar(tester, 'Avançar um lance');
    await _tocar(tester, 'Avançar um lance');
    expect(voz.tocadores.last.voz, _passos[2].fala.voz);
    expect(boardPieces(tester)['e5'], 'bp');

    await _tocar(tester, 'Pausar');
    expect(voz.tocadores.last.pausado, isTrue);
    await tester.pump(const Duration(seconds: 2));
    expect(_legenda(tester), _passos[2].fala.texto);
    await _tocar(tester, 'Continuar');
    expect(voz.tocadores.last.pausado, isFalse);

    final antes = voz.tocadores.length;
    await _tocar(tester, 'Repetir');
    expect(voz.tocadores.length, antes + 1);
    expect(voz.tocadores.last.voz, _passos[2].fala.voz);

    await _tocar(tester, 'Voltar um lance');
    expect(voz.tocadores.last.voz, _passos[1].fala.voz);
    expect(boardPieces(tester)['e5'], isNull);
    expect(boardPieces(tester)['e4'], 'wp');
    expect(_seta(tester), 'e2e4');
  });

  testWidgets('AB-16 sem áudio nem voz do aparelho, só a legenda, e a aula avança sozinha', (tester) async {
    await _abrir(tester, semVoz: true);
    await _escolher(tester, 'giuoco-piano');
    for (var i = 0; i < 300 && boardPieces(tester)['e4'] == null; i++) {
      await tester.pump(const Duration(milliseconds: 100));
    }
    expect(boardPieces(tester)['e4'], 'wp');
    expect(_legenda(tester), _giuoco.line[0].why);
    expect(find.textContaining('Voz gerada'), findsNothing);
    expect(find.text('Voz do aparelho.'), findsNothing);
  });

  testWidgets('AB-23 "Escolher a variação" mostra o nome de cada resposta e abre a aula da escolhida', (tester) async {
    await _abrir(tester);
    await tapVisible(tester, find.byKey(const ValueKey('choose-variation')));
    await settle(tester);
    for (final variation in _italiana.variations) {
      expect(find.text(variation.name), findsOneWidget);
    }
    await tapVisible(tester, find.byKey(const ValueKey('variation-hungara')));
    await settle(tester);
    expect(voz.tocadores.last.voz, _italiana.variations.last.aula.abre.voz);
    expect(_legenda(tester), _italiana.variations.last.aula.abre.texto);
    expect(find.byKey(const ValueKey('skip-lesson')), findsOneWidget);
  });
}
