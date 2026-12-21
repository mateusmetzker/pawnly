import 'package:flutter/material.dart';

import '../theme/tokens.dart';

/// O que os componentes leem do ambiente: os tokens do tema em uso, o tamanho de `1em` e se
/// estão dentro de um cartão noturno.
class Pawnly extends InheritedWidget {
  const Pawnly({super.key, required this.tokens, required this.em, this.night = false, required super.child});

  final PawnlyTokens tokens;

  /// Tamanho de letra da casca: de 14 a 16 px, como `.shell` na web (`100vw * 14 / 390`).
  final double em;

  /// Dentro de um cartão noturno (`.card.n`): texto, etiquetas e o Pip trocam de cor.
  final bool night;

  static Pawnly of(BuildContext context) {
    final found = context.dependOnInheritedWidgetOfExactType<Pawnly>();
    assert(found != null, 'falta o PawnlyScope acima deste widget');
    return found!;
  }

  @override
  bool updateShouldNotify(Pawnly oldWidget) =>
      tokens != oldWidget.tokens || em != oldWidget.em || night != oldWidget.night;
}

extension PawnlyContext on BuildContext {
  PawnlyTokens get tk => Pawnly.of(this).tokens;
  double get em => Pawnly.of(this).em;
  bool get onNight => Pawnly.of(this).night;

  /// A cor de texto do lugar: Ink, ou a cor clara dentro de cartão noturno.
  Color get fg => onNight ? tk.onNight : tk.ink;

  /// A cor de texto secundário do lugar.
  Color get fgMuted => onNight ? tk.onNight2 : tk.ink3;
}

/// Estilo de texto em `em`: [size] e [spacing] são relativos ao tamanho de letra da casca.
TextStyle ts(
  BuildContext context, {
  double size = 1,
  FontWeight weight = FontWeight.w400,
  Color? color,
  double? height,
  double spacing = 0,
}) => TextStyle(
  fontFamily: kFontFamily,
  fontSize: context.em * size,
  fontWeight: weight,
  color: color ?? context.fg,
  height: height,
  letterSpacing: spacing * context.em * size,
  decoration: TextDecoration.none,
);

/// Escolhe os tokens pelo tema do sistema (MOB-03) e define `1em` pela largura da tela.
class PawnlyScope extends StatelessWidget {
  const PawnlyScope({super.key, required this.child});

  final Widget child;

  static PawnlyTokens tokensFor(Brightness brightness) =>
      brightness == Brightness.dark ? PawnlyTokens.darkTheme : PawnlyTokens.light;

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    final tokens = tokensFor(media.platformBrightness);
    final em = (media.size.width * 14 / 390).clamp(14.0, 16.0);
    return Pawnly(
      tokens: tokens,
      em: em,
      child: DefaultTextStyle(
        style: TextStyle(
          fontFamily: kFontFamily,
          fontSize: em,
          height: 1.4,
          color: tokens.ink,
          fontWeight: FontWeight.w400,
          decoration: TextDecoration.none,
        ),
        child: child,
      ),
    );
  }
}

/// O tema do Material para o que o app usa dele (campos de texto e rotas), com as cores dos tokens.
ThemeData materialThemeFor(PawnlyTokens tokens) => ThemeData(
  useMaterial3: true,
  brightness: tokens.dark ? Brightness.dark : Brightness.light,
  fontFamily: kFontFamily,
  scaffoldBackgroundColor: tokens.appBg,
  colorScheme: ColorScheme(
    brightness: tokens.dark ? Brightness.dark : Brightness.light,
    primary: tokens.ink,
    onPrimary: tokens.bg,
    secondary: tokens.volt,
    onSecondary: tokens.voltInk,
    error: tokens.ink,
    onError: tokens.bg,
    surface: tokens.appBg,
    onSurface: tokens.ink,
  ),
  splashFactory: NoSplash.splashFactory,
  highlightColor: Colors.transparent,
  textSelectionTheme: TextSelectionThemeData(
    cursorColor: tokens.ink,
    selectionColor: tokens.halo,
    selectionHandleColor: tokens.ink,
  ),
);
