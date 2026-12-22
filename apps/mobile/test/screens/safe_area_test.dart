import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../support/harness.dart';

void main() {
  setUpAll(loadAppFont);

  testWidgets('AB-44 nada passa por baixo da barra de status, nem rolando a tela', (tester) async {
    await pumpApp(tester);
    // 50 px lógicos de barra de status
    tester.view.padding = const FakeViewPadding(top: 100);
    tester.view.viewPadding = const FakeViewPadding(top: 100);

    Future<void> confere(String tela) async {
      await settle(tester);
      final rolagem = find.byType(SingleChildScrollView).last;
      expect(tester.getTopLeft(rolagem).dy, 50, reason: tela);
      await tester.drag(rolagem, const Offset(0, -300));
      await settle(tester);
      expect(tester.getTopLeft(rolagem).dy, 50, reason: '$tela rolada');
    }

    await confere('início');
    for (final aba in ['trilha', 'treinar', 'progresso']) {
      await tester.tap(find.byKey(ValueKey('tab-$aba')));
      await confere(aba);
    }
    await tester.tap(find.byKey(const ValueKey('tab-treinar')));
    await settle(tester);
    await tester.drag(find.byType(SingleChildScrollView).last, const Offset(0, 600));
    await settle(tester);
    await tester.tap(find.byKey(const ValueKey('train-openings')));
    await settle(tester);
    await tester.tap(find.byKey(const ValueKey('opening-italiana')));
    await confere('aula de abertura');
  });
}
