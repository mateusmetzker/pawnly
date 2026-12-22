import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/pip/characters.dart';
import 'package:pawnly/pip/pip.dart';
import 'package:pawnly/theme/tokens.dart';
import 'package:pawnly/ui/theme.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../support/harness.dart';

Brightness _brilho(WidgetTester tester) => Theme.of(tester.element(find.byType(Scaffold).first)).brightness;

Color _chao(WidgetTester tester) => tester.element(find.byType(Scaffold).first).tk.appBg;

Future<void> _progresso(WidgetTester tester) async {
  await tester.tap(find.byKey(const ValueKey('tab-progresso')));
  await settle(tester);
}

Future<void> _escolher(WidgetTester tester, String label) async {
  await tapVisible(tester, find.text(label));
  await settle(tester);
}

void main() {
  setUpAll(loadAppFont);

  testWidgets('AB-40 o tema começa no automático e a escolha muda as telas', (tester) async {
    await pumpApp(tester, brightness: Brightness.dark);
    expect(_brilho(tester), Brightness.dark);
    await _progresso(tester);
    final prefs = await SharedPreferences.getInstance();
    await _escolher(tester, 'Claro');
    expect(prefs.getString('pawnly.tema'), 'light');
    expect(_brilho(tester), Brightness.light);
    expect(_chao(tester), PawnlyTokens.light.appBg);
    await _escolher(tester, 'Automático');
    expect(prefs.containsKey('pawnly.tema'), isFalse);
    expect(_brilho(tester), Brightness.dark);
    await _escolher(tester, 'Escuro');
    expect(prefs.getString('pawnly.tema'), 'dark');
    expect(_chao(tester), PawnlyTokens.darkTheme.appBg);
  });

  testWidgets('AB-40 a escolha guardada vale ao abrir de novo', (tester) async {
    await pumpApp(tester, stored: {'pawnly.tema': 'dark'});
    expect(_brilho(tester), Brightness.dark);
    expect(_chao(tester), PawnlyTokens.darkTheme.appBg);
  });

  testWidgets('AB-41 cada colega é a imagem de pelúcia da peça, no quadro do Pip', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Row(children: [Character('n', width: 60), Character('k', width: 60), Character('p', width: 60)]),
      ),
    );
    final camadas = tester.widgetList<PipLayer>(find.byType(PipLayer)).map((c) => c.name);
    expect(camadas, ['colega-n', 'colega-k', 'base', 'olhos-feliz', 'rosto-feliz']);
    expect(tester.getSize(find.byType(Character).at(0)), tester.getSize(find.byType(Character).at(2)));
  });

  testWidgets('AB-42 o app guarda o aviso da GPL e o código-fonte na tela de licenças', (tester) async {
    await pumpApp(tester);
    await _progresso(tester);
    expect(find.textContaining('Stockfish'), findsNothing);
    await tapVisible(tester, find.byKey(const ValueKey('licenses')));
    await settle(tester);
    final texto = tester.widget<SelectableText>(find.byType(SelectableText)).data!;
    expect(texto, contains('GNU General Public License'));
    expect(texto, contains('https://github.com/official-stockfish/Stockfish'));
  });
}
