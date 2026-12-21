import 'package:flutter/widgets.dart';

/// Tokens do design system do Pawnly: os mesmos nomes e valores de `apps/web/src/styles/tokens.css`.
/// Um teste de paridade lê o CSS e falha se algo divergir.
///
/// Pedra quente, filetes e um único ciano, que só entra como preenchimento de ação e progresso.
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
    required this.brd2,
    required this.ash,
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
    required this.tint,
    required this.cy,
    required this.cye,
    required this.wash,
    required this.onCy,
    required this.soot,
    required this.onSoot,
    required this.appBg,
    required this.soft,
    required this.soft2,
    required this.ik0,
    required this.ikf0,
    required this.ik,
    required this.ikFg,
    required this.mkInk,
    required this.navUp,
    required this.sqL,
    required this.sqD,
    required this.pcL,
    required this.pcD,
    required this.pcStroke,
    required this.pcDStroke,
    required this.coL,
    required this.coD,
  });

  final bool dark;
  final Color bg;
  final Color bg2;
  final Color surf;
  final Color surf2;
  final Color chip;
  final Color solid;
  final Color surfBrd;
  final Color brd2;
  final Color ash;
  final Color hi;
  final Color ink;
  final Color ink2;
  final Color ink3;
  final Color line;
  final Color night;
  final Color night2;
  final Color nightBrd;
  final Color onNight;
  final Color onNight2;
  final Color tint;
  final Color cy;
  final Color cye;
  final Color wash;
  final Color onCy;
  final Color soot;
  final Color onSoot;
  final Color appBg;
  final Color soft;
  final Color soft2;
  final Color ik0;
  final Color ikf0;
  final Color ik;
  final Color ikFg;
  final Color mkInk;
  final Color navUp;
  final Color sqL;
  final Color sqD;
  final Color pcL;
  final Color pcD;
  final Color pcStroke;
  final Color pcDStroke;
  final Color coL;
  final Color coD;

  /// `:root` de tokens.css.
  static const PawnlyTokens light = PawnlyTokens(
    dark: false,
    bg: Color(0xFFFAFAF9),
    bg2: Color(0xFFF5F5F4),
    surf: Color(0xFFFFFFFF),
    surf2: Color(0xFFFFFFFF),
    chip: Color(0xFFFFFFFF),
    solid: Color(0xFFFFFFFF),
    surfBrd: Color(0xFFE8E6E5),
    brd2: Color(0xFFD6D3D1),
    ash: Color(0xFFA8A29E),
    hi: Color(0x00000000),
    ink: Color(0xFF0C0A09),
    ink2: Color(0xFF78716C),
    ink3: Color(0xFF78716C),
    line: Color(0xFFE8E6E5),
    night: Color(0xFFFFFFFF),
    night2: Color(0xFFFFFFFF),
    nightBrd: Color(0xFFE8E6E5),
    onNight: Color(0xFF0C0A09),
    onNight2: Color(0xFF78716C),
    tint: Color(0xFFF5F5F4),
    cy: Color(0xFF3BA6F1),
    cye: Color(0xFF3398E1),
    wash: Color(0xFFC1E1F7),
    onCy: Color(0xFF0C0A09),
    soot: Color(0xFF1C1917),
    onSoot: Color(0xFFFFFFFF),
    appBg: Color(0xFFFAFAF9),
    soft: Color(0xFFF0EFEE),
    soft2: Color(0xFFE8E6E5),
    ik0: Color(0xFF1C1917),
    ikf0: Color(0xFFFFFFFF),
    ik: Color(0xFF1C1917),
    ikFg: Color(0xFFFFFFFF),
    mkInk: Color(0xFF0C0A09),
    navUp: Color(0xFFFFFFFF),
    sqL: Color(0xFFFFFFFF),
    sqD: Color(0xFFD6D3D1),
    pcL: Color(0xFFFFFFFF),
    pcD: Color(0xFF1C1917),
    pcStroke: Color(0xFF0C0A09),
    pcDStroke: Color(0xFF0C0A09),
    coL: Color(0xFF57534E),
    coD: Color(0xFF57534E),
  );

  /// `[data-theme=dark]` de tokens.css, por cima de `:root`.
  static const PawnlyTokens darkTheme = PawnlyTokens(
    dark: true,
    bg: Color(0xFF0C0A09),
    bg2: Color(0xFF1C1917),
    surf: Color(0xFF1C1917),
    surf2: Color(0xFF1C1917),
    chip: Color(0xFF1C1917),
    solid: Color(0xFF1C1917),
    surfBrd: Color(0xFF292524),
    brd2: Color(0xFF44403C),
    ash: Color(0xFF78716C),
    hi: Color(0x00000000),
    ink: Color(0xFFFAFAF9),
    ink2: Color(0xFFA8A29E),
    ink3: Color(0xFFA8A29E),
    line: Color(0xFF292524),
    night: Color(0xFF1C1917),
    night2: Color(0xFF1C1917),
    nightBrd: Color(0xFF292524),
    onNight: Color(0xFFFAFAF9),
    onNight2: Color(0xFFA8A29E),
    tint: Color(0xFF292524),
    cy: Color(0xFF3BA6F1),
    cye: Color(0xFF3398E1),
    wash: Color(0xFF163B57),
    onCy: Color(0xFF0C0A09),
    soot: Color(0xFFFAFAF9),
    onSoot: Color(0xFF0C0A09),
    appBg: Color(0xFF0C0A09),
    soft: Color(0xFF292524),
    soft2: Color(0xFF3A3532),
    ik0: Color(0xFFFAFAF9),
    ikf0: Color(0xFF0C0A09),
    ik: Color(0xFFFAFAF9),
    ikFg: Color(0xFF0C0A09),
    mkInk: Color(0xFFFAFAF9),
    navUp: Color(0xFF1C1917),
    sqL: Color(0xFFA8A29E),
    sqD: Color(0xFF57534E),
    pcL: Color(0xFFFFFFFF),
    pcD: Color(0xFF1C1917),
    pcStroke: Color(0xFF0C0A09),
    pcDStroke: Color(0xFFE8E6E5),
    coL: Color(0xFF1C1917),
    coD: Color(0xFFE7E5E4),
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
    '--brd2': brd2,
    '--ash': ash,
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
    '--tint': tint,
    '--cy': cy,
    '--cye': cye,
    '--wash': wash,
    '--on-cy': onCy,
    '--soot': soot,
    '--on-soot': onSoot,
    '--app-bg': appBg,
    '--soft': soft,
    '--soft2': soft2,
    '--ik0': ik0,
    '--ikf0': ikf0,
    '--ik': ik,
    '--ik-fg': ikFg,
    '--mk-ink': mkInk,
    '--nav-up': navUp,
    '--sq-l': sqL,
    '--sq-d': sqD,
    '--pc-l': pcL,
    '--pc-d': pcD,
    '--pc-stroke': pcStroke,
    '--pc-d-stroke': pcDStroke,
    '--co-l': coL,
    '--co-d': coD,
  };
}

/// `--font`: Inter, empacotada no app (sem rede).
const String kFontFamily = 'Inter';

/// `--display`: Inter Tight, a dos títulos.
const String kDisplayFamily = 'Inter Tight';

/// `--tap`: alvo de toque mínimo, em px lógicos.
const double kTap = 44;

/// `--ease`: cubic-bezier(.23,1,.32,1).
const Cubic kEase = Cubic(.23, 1, .32, 1);

/// Raios dos componentes, iguais aos do CSS da web: em px lógicos, menos [button], em `em`.
/// Abas e navegação usam [pill].
abstract final class PawnlyRadii {
  static const double pill = 999;
  static const double card = 10;
  static const double row = 10;
  static const double action = 10;
  static const double feedback = 10;
  static const double balloon = 10;
  static const double board = 6;
  static const double button = .8;
  static const double field = 6;
}

/// `--ring`: o anel fino e a sombra curta no lugar da borda.
List<BoxShadow> ringShadow(PawnlyTokens tokens) => tokens.dark
    ? const [
        BoxShadow(color: Color.fromRGBO(255, 255, 255, .07), spreadRadius: 1),
        BoxShadow(color: Color.fromRGBO(0, 0, 0, .4), offset: Offset(0, 1), blurRadius: 2),
      ]
    : const [
        BoxShadow(color: Color.fromRGBO(12, 10, 9, .07), spreadRadius: 1),
        BoxShadow(color: Color.fromRGBO(12, 10, 9, .04), offset: Offset(0, 2), blurRadius: 4),
      ];
