import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/aula/controlador.dart';
import 'package:pawnly/aula/palco.dart';
import 'package:pawnly/board/piece_shapes.dart';
import 'package:pawnly/pip/pip.dart';
import 'package:pawnly/theme/tokens.dart';
import 'package:pawnly/ui/theme.dart';

import '../support/fake_voz.dart';
import '../support/repo.dart';

void main() {
  test('MAS-12 o app desenha o Pip com as mesmas imagens da web, todas do repositório', () {
    final web = repoFile('apps/web/src/ui/Pip/img/base.webp').parent;
    final names = [for (final file in web.listSync()) file.uri.pathSegments.last]..sort();
    expect(names.length, greaterThan(20));
    for (final name in names) {
      expect(
        repoFile('apps/mobile/assets/pip/$name').readAsBytesSync(),
        repoFile('apps/web/src/ui/Pip/img/$name').readAsBytesSync(),
        reason: name,
      );
    }
    for (final mood in PipMood.values) {
      expect(names, contains('rosto-${mood.name}.webp'));
      if (kPipBlinking.contains(mood)) expect(names, contains('olhos-${mood.name}.webp'));
    }
    expect(readRepo('apps/mobile/lib/pip/pip.dart'), isNot(contains(RegExp(r'http|NetworkImage|Image\.network'))));
    expect(readRepo('LICENSE'), startsWith('MIT License'));
  });

  testWidgets('MAS-12 as seis expressões desenham na tela, sem erro', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: materialThemeFor(PawnlyTokens.light),
        builder: (context, child) => PawnlyScope(child: child!),
        home: MediaQuery(
          data: const MediaQueryData(disableAnimations: true),
          child: Wrap(children: [for (final mood in PipMood.values) Pip(mood: mood)]),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.byType(Pip), findsNWidgets(6));
    expect(tester.takeException(), isNull);
  });

  testWidgets('AB-36 a boca da aula desenhada no app está na altura da arte nova', (tester) async {
    final aula = ControladorDaAula(FakeVoz(semVoz: true));
    addTearDown(aula.dispose);
    await tester.pumpWidget(
      MaterialApp(
        theme: materialThemeFor(PawnlyTokens.light),
        builder: (context, child) => PawnlyScope(child: child!),
        home: Center(
          child: SizedBox(
            width: 320,
            height: 320,
            child: PalcoDaAula(aula: aula, pieces: const {}, orientation: 'white'),
          ),
        ),
      ),
    );
    await tester.pump();
    final rosto = find.byWidgetPredicate((w) => w is CustomPaint && '${w.painter.runtimeType}' == '_RostoPainter');
    // no quadro de 120 x 132 do Pip, o mesmo `cy` 40.8 da web
    Rect? boca;
    expect(
      rosto,
      paints
        ..something((method, arguments) {
          if (method != #drawOval) return false;
          boca = arguments.first as Rect;
          return true;
        }),
    );
    expect(boca!.center.dx, closeTo(60, .01));
    expect(boca!.center.dy, closeTo(40.8, .01));
  });

  test('MOB-03 as peças do tabuleiro têm as mesmas formas das da web', () {
    final source = readRepo('apps/web/src/ui/Board/pieces.tsx');
    final web = {
      for (final match in RegExp(r"^  ([wb][prnbqk]): '(.*)',$", multiLine: true).allMatches(source))
        match.group(1)!: match.group(2)!,
    };
    expect(kPieceSvg, web);
    expect(kPieceSvg, hasLength(12));
  });
}
