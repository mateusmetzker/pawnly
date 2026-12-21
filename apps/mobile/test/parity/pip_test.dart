import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/board/piece_shapes.dart';
import 'package:pawnly/pip/pip.dart';
import 'package:pawnly/pip/pip_shapes.dart';
import 'package:pawnly/theme/tokens.dart';
import 'package:pawnly/ui/theme.dart';

import '../support/repo.dart';

final RegExp _element = RegExp(r'<(path|rect|circle|ellipse)\s+([^>]*?)/>');
final RegExp _attribute = RegExp(r'([a-zA-Z-]+)="([^"]*)"');

Map<String, String> _attributes(String source) => {
  for (final match in _attribute.allMatches(source)) match.group(1)!: match.group(2)!,
};

/// Uma forma como texto, com os atributos em ordem: é o que se compara.
String _shape(String tag, String cls, Map<String, String> attrs) =>
    '$tag .$cls ${(attrs.keys.toList()..sort()).map((key) => '$key=${attrs[key]}').join(' ')}';

/// As formas de um símbolo do sprite, na ordem do arquivo.
List<String> _symbol(String svg, String mood) {
  final body = RegExp('<symbol id="pip-$mood"[^>]*>(.*?)</symbol>', dotAll: true).firstMatch(svg);
  expect(body, isNotNull, reason: 'o sprite da web não tem pip-$mood');
  return [
    for (final match in _element.allMatches(body!.group(1)!))
      () {
        final attrs = _attributes(match.group(2)!);
        final cls = attrs.remove('class')!;
        return _shape(match.group(1)!, cls, attrs);
      }(),
  ];
}

void main() {
  final sprite = readRepo('apps/web/src/ui/Pip/pip.svg');

  test('MAS-12 o app desenha as seis expressões com as mesmas formas do sprite da web', () {
    expect(PipMood.values, hasLength(6));
    for (final mood in PipMood.values) {
      final app = [for (final shape in pipShapesOf(mood)) _shape(shape.tag, shape.cls, shape.attrs)];
      expect(app, unorderedEquals(_symbol(sprite, mood.name)), reason: mood.name);
    }
  });

  test('MAS-12 o desenho do Pip é SVG embutido: sem imagem externa e sem pedido de rede', () {
    for (final mood in PipMood.values) {
      final svg = pipSvg(pipShapesOf(mood), body: Colors.black, face: Colors.white, shadow: Colors.grey);
      expect(svg, isNot(contains('<image')));
      expect(svg, isNot(contains('href')));
      expect(svg.replaceAll('http://www.w3.org/2000/svg', ''), isNot(contains('http')));
    }
    for (final file in ['pip.dart', 'pip_shapes.dart']) {
      final source = readRepo('apps/mobile/lib/pip/$file').replaceAll('http://www.w3.org/2000/svg', '');
      expect(source, isNot(contains(RegExp(r'http|Image\.|NetworkImage|AssetImage|SvgPicture\.(network|asset)'))), reason: file);
    }
    expect(readRepo('LICENSE'), startsWith('MIT License'));
    expect(sprite, contains('(MIT)'));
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

  test('MOB-03 as peças do tabuleiro têm as mesmas formas das da web', () {
    final source = readRepo('apps/web/src/ui/Board/pieces.tsx');
    List<String> shapes(String jsx) => [
      for (final match in _element.allMatches(jsx.replaceAll('className=', 'class=')))
        () {
          final attrs = _attributes(match.group(2)!);
          final cls = attrs.remove('class')!;
          return _shape(match.group(1)!, cls, attrs);
        }(),
    ];
    final base = RegExp(r'const BASE = (<rect [^>]*/>)').firstMatch(source)!.group(1)!;
    for (final MapEntry(key: type, value: app) in kPieceShapes.entries) {
      final block = RegExp('^  $type: \\(\\n(.*?)^  \\),', multiLine: true, dotAll: true).firstMatch(source);
      expect(block, isNotNull, reason: 'pieces.tsx sem a peça $type');
      expect(
        [for (final (cls, tag, attrs) in app) _shape(tag, cls, _attributes(attrs))],
        shapes(block!.group(1)!.replaceAll('{BASE}', base)),
        reason: type,
      );
    }
    expect(kPieceShapes.keys, hasLength(6));
  });
}
