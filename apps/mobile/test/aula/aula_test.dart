import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/aula/controlador.dart';
import 'package:pawnly/aula/meios.dart';
import 'package:pawnly/aula/narracao.dart';
import 'package:pawnly/aula/palco.dart';
import 'package:pawnly/aula/roteiro.dart';
import 'package:pawnly/ui/theme.dart';

class _SemVoz implements AulaMeios {
  @override
  Future<(Tocador, List<Marca>)?> carregar(String voz) async => null;

  @override
  Future<void Function()?> falarNoAparelho(String texto, void Function() fim, {double ritmo = 1}) async => null;
}

final _passo = AulaPasso.fromJson({
  'explica': [
    {
      'texto': 'O peão está em e2.',
      'voz': '000000000001',
      'cenas': [
        {
          'em': 'peão',
          'casas': ['e2'],
          'aponta': 'e2',
          'pip': 'g3',
        },
        {'em': 'e2', 'mover': 'e2e4', 'aponta': 'e4'},
      ],
    },
  ],
  'vez': {'texto': 'Sua vez.', 'voz': '000000000002', 'cenas': <Object>[]},
  'dica': {'texto': 'Quase!', 'voz': '000000000003', 'cenas': <Object>[]},
  'acerto': {'texto': 'Isso!', 'voz': '000000000004', 'cenas': <Object>[]},
})!;

void main() {
  test('AUL-05 AUL-06 o relógio da fala é o mesmo da web', () {
    final palavras = palavrasDaFala('O peão anda. Esta é a casa e2.');
    expect(palavras.first.de, 250);
    expect(palavras[3].de - palavras[2].ate, 420);
    final marcadas = palavrasDaFala('O peão anda.', [(100, 400, 2)]);
    expect((marcadas[1].de, marcadas[1].ate), (100, 400));
    expect(bocaEm(50, marcadas), 0);
  });

  testWidgets('AUL-08 AUL-09 AUL-10 legenda, cenas, pular e calar', (tester) async {
    final aula = ControladorDaAula(_SemVoz())..dizer(_passo.abertura);
    await tester.pump(const Duration(milliseconds: 100));
    expect((aula.falando, aula.modo), (true, ModoDeVoz.legenda));
    await tester.pump(const Duration(milliseconds: 600));
    expect(aula.desenho.casas, ['e2']);
    expect((aula.pip, aula.aponta), ('g3', 'e2'));
    aula.pular();
    await tester.pump(const Duration(milliseconds: 100));
    expect(aula.fala?.texto, 'Sua vez.');
    aula.calar();
    expect((aula.falando, aula.desenho.casas.length, aula.aponta), (false, 0, null));
    aula.dispose();
  });

  testWidgets('AUL-15 o tabuleiro mostra o Pip e a legenda com os controles', (tester) async {
    final aula = ControladorDaAula(_SemVoz())..dizer(_passo.abertura);
    await tester.pumpWidget(
      MaterialApp(
        home: PawnlyScope(
          child: Material(
            child: ListView(
              children: [
                SizedBox(
                  width: 320,
                  height: 320,
                  child: PalcoDaAula(aula: aula, pieces: const {'e2': 'wp'}, orientation: 'white'),
                ),
                Narracao(aula: aula, passo: _passo),
              ],
            ),
          ),
        ),
      ),
    );
    await tester.pump(const Duration(seconds: 3));
    expect(find.byKey(const ValueKey('aula-pip')), findsOneWidget);
    expect(find.byKey(const ValueKey('aula-legenda')), findsOneWidget);
    expect(find.byKey(const ValueKey('fantasma-e2e4')), findsOneWidget);
    await tester.tap(find.text('Mudo'));
    await tester.pump(const Duration(milliseconds: 100));
    expect(find.text('Com som'), findsOneWidget);
    aula.dispose();
  });
}
