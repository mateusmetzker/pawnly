import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/theme/tokens.dart';
import 'package:pawnly/ui/theme.dart';

import '../support/repo.dart';

/// `#rrggbb`, `rgba(r,g,b,a)` ou `transparent`, como em tokens.css.
Color? _color(String value) {
  if (value == 'transparent') return const Color(0x00000000);
  final hex = RegExp(r'^#([0-9a-fA-F]{6})$').firstMatch(value);
  if (hex != null) return Color(0xFF000000 | int.parse(hex.group(1)!, radix: 16));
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

    test('MOB-03 o tema $name do Material usa o chão, a tinta e a Outfit dos tokens', () {
      final theme = materialThemeFor(tokens);
      expect(theme.scaffoldBackgroundColor, tokens.appBg);
      expect(theme.textTheme.bodyMedium!.fontFamily, kFontFamily);
      expect(theme.brightness, tokens.dark ? Brightness.dark : Brightness.light);
    });
  }

  test('MOB-03 fonte: a Outfit do app é o mesmo arquivo da web, nos quatro pesos', () {
    for (final weight in const [400, 500, 600, 700]) {
      final web = repoFile('apps/web/src/styles/fonts/outfit-$weight.ttf').readAsBytesSync();
      final app = repoFile('apps/mobile/assets/fonts/outfit-$weight.ttf').readAsBytesSync();
      expect(app, web, reason: 'peso $weight');
    }
  });

  test('MOB-03 raios, alvo de toque e curva iguais aos do CSS da web', () {
    final components = readRepo('apps/web/src/styles/components.css');
    double radius(String selector) {
      final rule = RegExp('^${RegExp.escape(selector)}\\{[^}]*?border-radius:([0-9.]+)(em|px)', multiLine: true)
          .firstMatch(components);
      expect(rule, isNotNull, reason: 'components.css sem o raio de $selector');
      return double.parse(rule!.group(1)!);
    }

    expect(PawnlyRadii.card, radius('.card'));
    expect(PawnlyRadii.row, radius('.les'));
    expect(PawnlyRadii.action, radius('.abtn'));
    expect(PawnlyRadii.feedback, radius('.fb'));
    expect(PawnlyRadii.pill, radius('.pbtn'));
    final board = readRepo('apps/web/src/styles/board.css');
    final pip = readRepo('apps/web/src/styles/pip.css');
    expect(RegExp(r'\.bwrap\{[^}]*border-radius:([0-9.]+)em').firstMatch(board)!.group(1), '${PawnlyRadii.board}');
    expect(RegExp(r'\.say\{[^}]*border-radius:([0-9.]+)em').firstMatch(pip)!.group(1), '${PawnlyRadii.balloon}');
    expect(kTap, double.parse(root()['--tap']!.replaceAll('px', '')));
    expect(root()['--ease'], 'cubic-bezier(.23,1,.32,1)');
    expect([kEase.a, kEase.b, kEase.c, kEase.d], [.23, 1, .32, 1]);
  });
}
