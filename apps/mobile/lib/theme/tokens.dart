import 'package:flutter/widgets.dart';

/// Tokens do design system do Pawnly: os mesmos nomes e valores de `apps/web/src/styles/tokens.css`.
/// Um teste de paridade lê o CSS e falha se algo divergir.
///
/// O clube de xadrez: marfim, ébano, ameixa de dia e latão à noite, e um só destaque, como preenchimento.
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
    required this.traco,
    required this.night,
    required this.night2,
    required this.nightBrd,
    required this.onNight,
    required this.onNight2,
    required this.tint,
    required this.cy,
    required this.cye,
    required this.actH,
    required this.wash,
    required this.onCy,
    required this.latao,
    required this.lataoW,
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
    required this.coL,
    required this.coD,
    required this.mark,
    required this.pipFill,
    required this.pipLine,
    required this.pipCol,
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
  final Color traco;
  final Color night;
  final Color night2;
  final Color nightBrd;
  final Color onNight;
  final Color onNight2;
  final Color tint;
  final Color cy;
  final Color cye;
  final Color actH;
  final Color wash;
  final Color onCy;
  final Color latao;
  final Color lataoW;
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
  final Color coL;
  final Color coD;
  final Color mark;
  final Color pipFill;
  final Color pipLine;
  final Color pipCol;

  /// `:root` de tokens.css.
  static const PawnlyTokens light = PawnlyTokens(
    dark: false,
    bg: Color(0xFFF7F1E5),
    bg2: Color(0xFFEFE6D3),
    surf: Color(0xFFFFFDF8),
    surf2: Color(0xFFFFFDF8),
    chip: Color(0xFFFFFDF8),
    solid: Color(0xFFFFFDF8),
    surfBrd: Color(0xFFE2D5BD),
    brd2: Color(0xFFD8C9AB),
    ash: Color(0xFF7A6D62),
    hi: Color(0x00000000),
    ink: Color(0xFF241A2B),
    ink2: Color(0xFF54485A),
    ink3: Color(0xFF776A7A),
    line: Color(0xFFE2D5BD),
    traco: Color(0xFF241A2B),
    night: Color(0xFFFFFDF8),
    night2: Color(0xFFFFFDF8),
    nightBrd: Color(0xFFE2D5BD),
    onNight: Color(0xFF241A2B),
    onNight2: Color(0xFF54485A),
    tint: Color(0xFFEFE6D3),
    cy: Color(0xFF6D3FA0),
    cye: Color(0xFF6D3FA0),
    actH: Color(0xFF7D4BB4),
    wash: Color(0xFFEADCF6),
    onCy: Color(0xFFFFFDF8),
    latao: Color(0xFFE9B23C),
    lataoW: Color(0xFFFBE9BD),
    soot: Color(0xFF241A2B),
    onSoot: Color(0xFFF7F1E5),
    appBg: Color(0xFFF7F1E5),
    soft: Color(0xFFEFE6D3),
    soft2: Color(0xFFE2D5BD),
    ik0: Color(0xFF241A2B),
    ikf0: Color(0xFFF7F1E5),
    ik: Color(0xFF241A2B),
    ikFg: Color(0xFFF7F1E5),
    mkInk: Color(0xFF6D3FA0),
    navUp: Color(0xFFF7F1E5),
    sqL: Color(0xFFF3E3C3),
    sqD: Color(0xFFB9875B),
    coL: Color(0xFF8A5C36),
    coD: Color(0xFFFDF0D4),
    mark: Color(0xFFE9B23C),
    pipFill: Color(0xFF8D5CC4),
    pipLine: Color(0xFF241A2B),
    pipCol: Color(0xFFE9B23C),
  );

  /// `[data-theme=dark]` de tokens.css, por cima de `:root`.
  static const PawnlyTokens darkTheme = PawnlyTokens(
    dark: true,
    bg: Color(0xFF17111C),
    bg2: Color(0xFF1E1724),
    surf: Color(0xFF261E2B),
    surf2: Color(0xFF261E2B),
    chip: Color(0xFF261E2B),
    solid: Color(0xFF261E2B),
    surfBrd: Color(0xFF4A3B43),
    brd2: Color(0xFF6A5248),
    ash: Color(0xFFB3A6B8),
    hi: Color(0x00000000),
    ink: Color(0xFFF6EEE0),
    ink2: Color(0xFFD5C9D8),
    ink3: Color(0xFFB3A6B8),
    line: Color(0xFF4A3B43),
    traco: Color(0xFF0B080D),
    night: Color(0xFF261E2B),
    night2: Color(0xFF261E2B),
    nightBrd: Color(0xFF4A3B43),
    onNight: Color(0xFFF6EEE0),
    onNight2: Color(0xFFD5C9D8),
    tint: Color(0xFF30252F),
    cy: Color(0xFFE9B23C),
    cye: Color(0xFFE9B23C),
    actH: Color(0xFFF3C766),
    wash: Color(0xFF4A3A17),
    onCy: Color(0xFF241A2B),
    latao: Color(0xFFE9B23C),
    lataoW: Color(0xFF46361A),
    soot: Color(0xFFF6EEE0),
    onSoot: Color(0xFF17111C),
    appBg: Color(0xFF17111C),
    soft: Color(0xFF30252F),
    soft2: Color(0xFF4A3B43),
    ik0: Color(0xFFF6EEE0),
    ikf0: Color(0xFF17111C),
    ik: Color(0xFFF6EEE0),
    ikFg: Color(0xFF17111C),
    mkInk: Color(0xFFE9B23C),
    navUp: Color(0xFF17111C),
    sqL: Color(0xFFE2CDA6),
    sqD: Color(0xFF96693F),
    coL: Color(0xFF6D4526),
    coD: Color(0xFFFDF0D4),
    mark: Color(0xFFE9B23C),
    pipFill: Color(0xFFA77BD9),
    pipLine: Color(0xFF120D16),
    pipCol: Color(0xFFE9B23C),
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
    '--traco': traco,
    '--night': night,
    '--night2': night2,
    '--night-brd': nightBrd,
    '--on-night': onNight,
    '--on-night2': onNight2,
    '--tint': tint,
    '--cy': cy,
    '--cye': cye,
    '--act-h': actH,
    '--wash': wash,
    '--on-cy': onCy,
    '--latao': latao,
    '--latao-w': lataoW,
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
    '--co-l': coL,
    '--co-d': coD,
    '--mark': mark,
    '--pip-fill': pipFill,
    '--pip-line': pipLine,
    '--pip-col': pipCol,
  };
}

/// `--font`: Figtree, empacotada no app (sem rede).
const String kFontFamily = 'Figtree';

/// `--display`: Bricolage Grotesque, a dos títulos.
const String kDisplayFamily = 'Bricolage Grotesque';

/// `--tap`: alvo de toque mínimo, em px lógicos.
const double kTap = 44;

/// `--ease`: cubic-bezier(.2,0,0,1).
const Cubic kEase = Cubic(.2, 0, 0, 1);

/// Raios dos componentes, iguais aos do CSS da web: em px lógicos, menos [button], em `em`.
/// Abas e navegação usam [pill].
abstract final class PawnlyRadii {
  static const double pill = 999;
  static const double card = 18;
  static const double row = 14;
  static const double action = 14;
  static const double feedback = 18;
  static const double balloon = 18;
  static const double board = 20;
  static const double button = 999;
  static const double field = 999;
}

/// `--ring`: o contorno de 2 px das superfícies.
List<BoxShadow> ringShadow(PawnlyTokens tokens) => [BoxShadow(color: tokens.line, spreadRadius: 2)];

/// A sombra seca de adesivo, no que se toca ou se destaca.
List<BoxShadow> stickerShadow(PawnlyTokens tokens, [double offset = 3]) => [
  BoxShadow(color: tokens.traco, offset: Offset(offset, offset)),
];
