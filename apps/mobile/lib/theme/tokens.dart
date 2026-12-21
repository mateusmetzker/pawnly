import 'package:flutter/widgets.dart';

/// Tokens do design system do Pawnly (estilo Minimal Planner): os mesmos nomes e valores de
/// `apps/web/src/styles/tokens.css`. Um teste de paridade lê o CSS e falha se algo divergir.
///
/// Chão cinza-claro, vidro fosco, pílulas pretas e Volt só como preenchimento, nunca como cor
/// de texto sobre fundo claro.
@immutable
class PawnlyTokens {
  const PawnlyTokens({
    required this.dark,
    required this.bg,
    required this.bg2,
    required this.surf,
    required this.surf2,
    required this.chip,
    required this.solid,
    required this.surfBrd,
    required this.hi,
    required this.ink,
    required this.ink2,
    required this.ink3,
    required this.line,
    required this.night,
    required this.night2,
    required this.nightBrd,
    required this.onNight,
    required this.onNight2,
    required this.volt,
    required this.voltInk,
    required this.appBg,
    required this.ik0,
    required this.ikf0,
    required this.ik,
    required this.ikFg,
    required this.mkBg,
    required this.mkRim,
    required this.halo,
    required this.halo2,
    required this.halo3,
    required this.navUp,
    required this.sqL,
    required this.sqD,
    required this.pcL,
    required this.pcD,
    required this.pcStroke,
    required this.pcDStroke,
  });

  final bool dark;
  final Color bg, bg2, surf, surf2, chip, solid, surfBrd, hi, ink, ink2, ink3, line;
  final Color night, night2, nightBrd, onNight, onNight2, volt, voltInk, appBg;
  final Color ik0, ikf0, ik, ikFg, mkBg, mkRim, halo, halo2, halo3, navUp;
  final Color sqL, sqD, pcL, pcD, pcStroke, pcDStroke;

  static const Color _volt = Color(0xFFB6FF3B);
  static const Color _ink = Color(0xFF0E0E10);

  /// `:root` de tokens.css.
  static const PawnlyTokens light = PawnlyTokens(
    dark: false,
    bg: Color(0xFFEBEBED),
    bg2: Color(0xFFE1E1E4),
    surf: Color.fromRGBO(255, 255, 255, .62),
    surf2: Color.fromRGBO(255, 255, 255, .85),
    chip: Color(0xFFFBFBFC),
    solid: Color(0xFFF6F6F8),
    surfBrd: Color.fromRGBO(255, 255, 255, .95),
    hi: Color.fromRGBO(255, 255, 255, .8),
    ink: _ink,
    ink2: Color(0xFF45464C),
    ink3: Color(0xFF64656C),
    line: Color.fromRGBO(14, 14, 16, .1),
    night: Color(0xFF0C0C0D),
    night2: Color(0xFF18181A),
    nightBrd: Color.fromRGBO(255, 255, 255, .09),
    onNight: Color(0xFFF4F4F5),
    onNight2: Color(0xFFA9AAB1),
    volt: _volt,
    voltInk: _ink,
    appBg: Color(0xFFE8E8EA),
    ik0: _ink,
    ikf0: _volt,
    ik: _ink,
    ikFg: _volt,
    mkBg: _ink,
    mkRim: Color(0x00000000),
    halo: Color.fromRGBO(182, 255, 59, .34),
    halo2: Color.fromRGBO(182, 255, 59, .1),
    halo3: Color.fromRGBO(182, 255, 59, .2),
    navUp: Color.fromRGBO(255, 255, 255, .85),
    sqL: Color(0xFFF6F6F8),
    sqD: Color(0xFFB3B4BC),
    pcL: Color(0xFFFCFCFD),
    pcD: Color(0xFF18181A),
    pcStroke: _ink,
    pcDStroke: Color.fromRGBO(255, 255, 255, .72),
  );

  /// `[data-theme=dark]` de tokens.css, por cima de `:root`.
  static const PawnlyTokens darkTheme = PawnlyTokens(
    dark: true,
    bg: Color(0xFF0E0E10),
    bg2: Color(0xFF141416),
    surf: Color.fromRGBO(255, 255, 255, .05),
    surf2: Color.fromRGBO(255, 255, 255, .08),
    chip: Color(0xFF1D1D20),
    solid: Color(0xFF1A1A1D),
    surfBrd: Color.fromRGBO(255, 255, 255, .09),
    hi: Color.fromRGBO(255, 255, 255, .07),
    ink: Color(0xFFF3F3F4),
    ink2: Color(0xFFC0C1C7),
    ink3: Color(0xFF93949B),
    line: Color.fromRGBO(255, 255, 255, .1),
    night: Color(0xFF18181B),
    night2: Color(0xFF222226),
    nightBrd: Color.fromRGBO(255, 255, 255, .09),
    onNight: Color(0xFFF4F4F5),
    onNight2: Color(0xFFA9AAB1),
    volt: _volt,
    voltInk: _ink,
    appBg: Color(0xFF131315),
    ik0: _volt,
    ikf0: _ink,
    ik: _volt,
    ikFg: _ink,
    mkBg: Color(0xFF1C1C1F),
    mkRim: Color(0xFF2A2B30),
    halo: Color.fromRGBO(182, 255, 59, .17),
    halo2: Color.fromRGBO(182, 255, 59, .05),
    halo3: Color.fromRGBO(182, 255, 59, .1),
    navUp: Color.fromRGBO(24, 24, 27, .78),
    sqL: Color(0xFF56575F),
    sqD: Color(0xFF2B2B30),
    pcL: Color(0xFFFCFCFD),
    pcD: Color(0xFF0E0E10),
    pcStroke: _ink,
    pcDStroke: Color.fromRGBO(255, 255, 255, .6),
  );

  /// Os tokens pelo nome da variável CSS, para o teste de paridade com tokens.css.
  Map<String, Color> get cssVars => {
    '--bg': bg,
    '--bg2': bg2,
    '--surf': surf,
    '--surf2': surf2,
    '--chip': chip,
    '--solid': solid,
    '--surf-brd': surfBrd,
    '--hi': hi,
    '--ink': ink,
    '--ink2': ink2,
    '--ink3': ink3,
    '--line': line,
    '--night': night,
    '--night2': night2,
    '--night-brd': nightBrd,
    '--on-night': onNight,
    '--on-night2': onNight2,
    '--volt': volt,
    '--volt-ink': voltInk,
    '--app-bg': appBg,
    '--ik0': ik0,
    '--ikf0': ikf0,
    '--ik': ik,
    '--ik-fg': ikFg,
    '--mk-bg': mkBg,
    '--mk-rim': mkRim,
    '--halo': halo,
    '--halo2': halo2,
    '--halo3': halo3,
    '--nav-up': navUp,
    '--sq-l': sqL,
    '--sq-d': sqD,
    '--pc-l': pcL,
    '--pc-d': pcD,
    '--pc-stroke': pcStroke,
    '--pc-d-stroke': pcDStroke,
  };
}

/// `--font`: Outfit, empacotada no app (sem rede).
const String kFontFamily = 'Outfit';

/// `--tap`: alvo de toque mínimo, em px lógicos.
const double kTap = 44;

/// `--ease`: cubic-bezier(.23,1,.32,1).
const Cubic kEase = Cubic(.23, 1, .32, 1);

/// Raios dos componentes, em `em`, iguais aos de `apps/web/src/styles/components.css`.
/// Pílulas (botões, abas, campos, etiquetas) usam [pill].
abstract final class PawnlyRadii {
  static const double pill = 999;
  static const double card = 1.6;
  static const double row = 1.45;
  static const double action = 1.5;
  static const double feedback = 1.2;
  static const double balloon = 1.3;
  static const double board = 1.1;
}
