import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/theme/tokens.dart';
import 'package:pawnly/ui/theme.dart';

import '../support/repo.dart';

/// `#rrggbb`, `rgba(r,g,b,a)` ou `transparent`, como em tokens.css.
Color? _color(String value) {
  if (value == 'transparent') return const Color(0x00000000);
  final hex = RegExp(r'^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$').firstMatch(value);
  if (hex != null) {
    var digits = hex.group(1)!;
    if (digits.length == 3) digits = [for (final digit in digits.split('')) '$digit$digit'].join();
    return Color(0xFF000000 | int.parse(digits, radix: 16));
  }
  final rgba = RegExp(r'^rgba\((\d+),(\d+),(\d+),([0-9.]+)\)$').firstMatch(value.replaceAll(' ', ''));
  if (rgba == null) return null;
  return Color.fromRGBO(
    int.parse(rgba.group(1)!),
    int.parse(rgba.group(2)!),
    int.parse(rgba.group(3)!),
    double.parse(rgba.group(4)!),
  );
}

/// As variáveis declaradas no bloco que começa em [selector], no início de uma linha.
Map<String, String> _block(String css, String selector) {
  final start = css.indexOf('\n$selector{');
  expect(start, isNonNegative, reason: 'tokens.css sem o bloco $selector');
  final body = css.substring(css.indexOf('{', start) + 1, css.indexOf('}', start));
  return {
    for (final match in RegExp(r'(--[a-z0-9-]+):([^;]+);').allMatches(body)) match.group(1)!: match.group(2)!.trim(),
  };
}

void main() {
  Map<String, String> root() => _block(readRepo('apps/web/src/styles/tokens.css'), ':root');
  Map<String, String> dark() => {...root(), ..._block(readRepo('apps/web/src/styles/tokens.css'), '[data-theme=dark]')};

  for (final (name, read, tokens) in [('claro', root, PawnlyTokens.light), ('escuro', dark, PawnlyTokens.darkTheme)]) {
    test('MOB-03 cores do tema $name: nomes e valores iguais aos de tokens.css', () {
      final vars = read();
      final colors = {
        for (final entry in vars.entries)
          if (_color(entry.value) != null) entry.key: _color(entry.value)!,
      };
      expect(tokens.cssVars.keys.toSet(), colors.keys.toSet());
      for (final entry in colors.entries) {
        expect(tokens.cssVars[entry.key]!.toARGB32(), entry.value.toARGB32(), reason: '${entry.key} no tema $name');
      }
    });

    test('MOB-03 o tema $name do Material usa o chão, a tinta e a Figtree dos tokens', () {
      final theme = materialThemeFor(tokens);
      expect(theme.scaffoldBackgroundColor, tokens.appBg);
      expect(theme.textTheme.bodyMedium!.fontFamily, kFontFamily);
      expect(theme.brightness, tokens.dark ? Brightness.dark : Brightness.light);
    });
  }

  test('MOB-03 fonte: a Figtree e a Bricolage do app são os mesmos arquivos da web', () {
    for (final name in const ['figtree-500', 'figtree-700', 'figtree-800', 'bricolage-grotesque-600', 'bricolage-grotesque-800']) {
      final web = repoFile('apps/web/src/styles/fonts/$name.ttf').readAsBytesSync();
      final app = repoFile('apps/mobile/assets/fonts/$name.ttf').readAsBytesSync();
      expect(app, web, reason: name);
    }
  });

  test('MOB-03 raios, alvo de toque e curva iguais aos do CSS da web', () {
    String radius(String file, String selector) {
      final css = readRepo('apps/web/src/styles/$file');
      final rule = RegExp('(?:^|[}{])${RegExp.escape(selector)}\\{[^}]*?border-radius:([0-9.]+(?:em|px))', multiLine: true)
          .firstMatch(css);
      expect(rule, isNotNull, reason: '$file sem o raio de $selector');
      return rule!.group(1)!;
    }

    String px(double value) => '${value.toInt()}px';

    expect(radius('components.css', '.card'), px(PawnlyRadii.card));
    expect(radius('components.css', '.les'), px(PawnlyRadii.row));
    expect(radius('components.css', '.abtn'), px(PawnlyRadii.action));
    expect(radius('components.css', '.fb'), px(PawnlyRadii.feedback));
    expect(radius('components.css', '.fld'), px(PawnlyRadii.field));
    expect(radius('components.css', '.pbtn'), px(PawnlyRadii.button));
    expect(radius('board.css', '.bwrap'), px(PawnlyRadii.board));
    expect(radius('pip.css', '.say'), px(PawnlyRadii.balloon));
    expect(kTap, double.parse(root()['--tap']!.replaceAll('px', '')));
    expect(root()['--ease'], 'cubic-bezier(.2,0,0,1)');
    expect([kEase.a, kEase.b, kEase.c, kEase.d], [.2, 0, 0, 1]);
  });
}
