import 'dart:ui' show ImageFilter;

import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../l10n/texts.dart';
import '../theme/tokens.dart';
import 'icon_shapes.dart';
import 'theme.dart';

/// Os componentes do design system no app, com os mesmos nomes de classe do protótipo e da web
/// (`apps/web/src/styles/components.css`) nos comentários. Medidas em `em`.

String _hex(Color color) {
  final value = color.toARGB32() & 0xFFFFFF;
  return '#${value.toRadixString(16).padLeft(6, '0')}';
}

/// Ícone de traço do kit (`svg.i`), sempre decorativo.
class PIcon extends StatelessWidget {
  const PIcon(this.name, {super.key, this.size, this.color, this.strokeWidth = 2});

  final String name;

  /// Lado do ícone em px. Padrão: `1em`.
  final double? size;
  final Color? color;
  final double strokeWidth;

  @override
  Widget build(BuildContext context) {
    final side = size ?? context.em;
    final shapes = kIconShapes[name] ?? kIconShapes['pawn']!;
    return ExcludeSemantics(
      child: SvgPicture.string(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" '
        'stroke-width="$strokeWidth" stroke-linecap="round" stroke-linejoin="round">$shapes</svg>',
        width: side,
        height: side,
        colorFilter: ColorFilter.mode(color ?? DefaultTextStyle.of(context).style.color ?? context.fg, BlendMode.srcIn),
      ),
    );
  }
}

/// A marca do Pawnly (`.mk`): o peão Volt no quadrado Ink.
class Mark extends StatelessWidget {
  const Mark({super.key, this.size});

  final double? size;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final side = size ?? context.em * 2.6;
    final rim = tk.mkRim.a == 0 ? 'none' : _hex(tk.mkRim);
    return ExcludeSemantics(
      child: SvgPicture.string(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">'
        '<rect x=".5" y=".5" width="47" height="47" rx="14" fill="${_hex(tk.mkBg)}" stroke="$rim"/>'
        '<g fill="${_hex(tk.volt)}"><circle cx="24" cy="15.2" r="6.2"/><rect x="15" y="22.6" width="18" height="4" rx="2"/>'
        '<path d="M19.6 27.8h8.8c.3 3.9 2.3 6.5 4.9 9.1a1.5 1.5 0 0 1-1.1 2.6H15.8a1.5 1.5 0 0 1-1.1-2.6c2.6-2.6 4.6-5.2 4.9-9.1z"/></g>'
        '</svg>',
        width: side,
        height: side,
      ),
    );
  }
}

enum IcoTone { volt, ink, ghost }

/// Quadrado de ícone (`.ico`, `.ico.k`, `.ico.g`).
class IcoSquare extends StatelessWidget {
  const IcoSquare(this.icon, {super.key, this.tone = IcoTone.volt, this.size = 2.5});

  final String icon;
  final IcoTone tone;

  /// Lado em `em`.
  final double size;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final side = context.em * size;
    final (background, foreground) = switch (tone) {
      IcoTone.volt => (tk.volt, tk.voltInk),
      IcoTone.ink => (context.onNight ? tk.volt : tk.ik, context.onNight ? tk.voltInk : tk.ikFg),
      IcoTone.ghost => (tk.surf2, tk.ink),
    };
    return Container(
      width: side,
      height: side,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(side / 3),
        border: tone == IcoTone.ghost ? Border.all(color: tk.line) : null,
      ),
      child: PIcon(icon, size: side / 2, color: foreground),
    );
  }
}

/// Etiqueta em pílula (`.pill`, `.pill.v`).
class Pill extends StatelessWidget {
  const Pill(this.text, {super.key, this.icon, this.volt = false});

  final String text;
  final String? icon;
  final bool volt;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final em = context.em;
    final night = context.onNight;
    final foreground = volt ? tk.voltInk : (night ? tk.onNight : tk.ink2);
    return Container(
      padding: EdgeInsets.symmetric(horizontal: em * .8 * .82, vertical: em * .3 * .82),
      decoration: BoxDecoration(
        color: volt ? tk.volt : (night ? const Color.fromRGBO(255, 255, 255, .07) : tk.surf),
        borderRadius: BorderRadius.circular(PawnlyRadii.pill),
        border: volt ? null : Border.all(color: night ? tk.nightBrd : tk.surfBrd),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[PIcon(icon!, size: em * .82 * 1.1, color: foreground), SizedBox(width: em * .4 * .82)],
          Flexible(
            child: Text(
              text,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: ts(context, size: .82, weight: FontWeight.w500, color: foreground, height: 1.4),
            ),
          ),
        ],
      ),
    );
  }
}

/// Um toque com retorno de escala (`:active{transform:scale(.97)}`) e papel de botão.
class Tappable extends StatefulWidget {
  const Tappable({super.key, required this.onTap, required this.child, this.label, this.selected});

  final VoidCallback? onTap;
  final Widget child;

  /// Nome acessível, quando o conteúdo não tem texto.
  final String? label;
  final bool? selected;

  @override
  State<Tappable> createState() => _TappableState();
}

class _TappableState extends State<Tappable> {
  bool _down = false;

  void _set(bool down) {
    if (widget.onTap == null || _down == down) return;
    setState(() => _down = down);
  }

  @override
  Widget build(BuildContext context) {
    final still = MediaQuery.disableAnimationsOf(context);
    return Semantics(
      button: true,
      enabled: widget.onTap != null,
      label: widget.label,
      selected: widget.selected,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: widget.onTap,
        onTapDown: (_) => _set(true),
        onTapUp: (_) => _set(false),
        onTapCancel: () => _set(false),
        child: AnimatedScale(
          scale: _down && !still ? .97 : 1,
          duration: const Duration(milliseconds: 160),
          curve: kEase,
          child: Opacity(opacity: widget.onTap == null ? .5 : 1, child: widget.child),
        ),
      ),
    );
  }
}

/// Botão em pílula (`.pbtn`): preto por padrão, de vidro com [ghost]. [arrow] põe a setinha Volt.
class PButton extends StatelessWidget {
  const PButton(
    this.label, {
    super.key,
    required this.onPressed,
    this.icon,
    this.arrow = false,
    this.ghost = false,
    this.compact = false,
  });

  final String label;
  final VoidCallback? onPressed;
  final String? icon;
  final bool arrow;
  final bool ghost;

  /// Menos recuo lateral, para três botões caberem numa fileira de celular.
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final em = context.em;
    final foreground = ghost ? tk.ink : tk.bg;
    final side = compact ? em * .6 : (em * 1.1).clamp(22.0, double.infinity);
    return Tappable(
      onTap: onPressed,
      child: Container(
        constraints: const BoxConstraints(minHeight: kTap),
        padding: EdgeInsets.only(left: side, right: arrow ? side - em * .6 : side),
        decoration: BoxDecoration(
          color: ghost ? tk.surf : tk.ink,
          borderRadius: BorderRadius.circular(PawnlyRadii.pill),
          border: ghost ? Border.all(color: tk.surfBrd) : null,
          boxShadow: ghost
              ? null
              : [
                  BoxShadow(
                    color: const Color.fromRGBO(14, 14, 16, .55),
                    offset: Offset(0, em * .9),
                    blurRadius: em * 1.6,
                    spreadRadius: -em * .9,
                  ),
                ],
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          mainAxisSize: MainAxisSize.min,
          children: [
            if (icon != null) ...[PIcon(icon!, size: em * 1.15, color: foreground), SizedBox(width: em * .5)],
            Flexible(
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: ts(context, weight: FontWeight.w600, color: foreground),
              ),
            ),
            if (arrow) ...[
              SizedBox(width: em * .5),
              Container(
                width: em * 1.9,
                height: em * 1.9,
                alignment: Alignment.center,
                decoration: BoxDecoration(color: tk.volt, shape: BoxShape.circle),
                child: PIcon('arrow', size: em, color: tk.voltInk),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// Uma fileira de botões que dividem a largura (`.btns`).
class ButtonRow extends StatelessWidget {
  const ButtonRow({super.key, required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final gap = context.em * .5;
    return Row(
      children: [
        for (final (index, child) in children.indexed) ...[if (index > 0) SizedBox(width: gap), Expanded(child: child)],
      ],
    );
  }
}

/// Botão redondo de ícone (`.ib`).
class IconBtn extends StatelessWidget {
  const IconBtn(this.icon, {super.key, required this.label, required this.onPressed});

  final String icon;
  final String label;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final side = (context.em * 2.9).clamp(kTap, double.infinity);
    return Tappable(
      onTap: onPressed,
      label: label,
      child: Container(
        width: side,
        height: side,
        alignment: Alignment.center,
        decoration: BoxDecoration(color: tk.surf, shape: BoxShape.circle, border: Border.all(color: tk.surfBrd)),
        child: PIcon(icon, size: context.em * 1.25, color: tk.ink),
      ),
    );
  }
}

/// Cartão de vidro (`.card`) ou noturno (`.card.n`, com o halo Volt no topo).
class GlassCard extends StatelessWidget {
  const GlassCard({super.key, required this.child, this.night = false, this.padding});

  final Widget child;
  final bool night;
  final EdgeInsets? padding;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final em = context.em;
    final radius = BorderRadius.circular(em * PawnlyRadii.card);
    final inner = Padding(
      padding: padding ?? EdgeInsets.symmetric(horizontal: em * 1.1, vertical: em),
      child: child,
    );
    if (!night) {
      return Container(
        decoration: BoxDecoration(color: tk.surf, borderRadius: radius, border: Border.all(color: tk.surfBrd)),
        child: inner,
      );
    }
    return Pawnly(
      tokens: tk,
      em: em,
      night: true,
      child: ClipRRect(
        borderRadius: radius,
        child: Container(
          decoration: BoxDecoration(color: tk.night, borderRadius: radius, border: Border.all(color: tk.nightBrd)),
          child: CustomPaint(
            painter: _NightHaloPainter(),
            child: DefaultTextStyle.merge(style: TextStyle(color: tk.onNight), child: inner),
          ),
        ),
      ),
    );
  }
}

/// `.card.n::before`: radial-gradient(closest-side, rgba(182,255,59,.17), transparent), meio para fora do topo.
class _NightHaloPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final area = Rect.fromLTWH(size.width * .05, -size.height * .45, size.width * .9, size.height);
    paintEllipseGlow(canvas, area, const [Color.fromRGBO(182, 255, 59, .17), Color.fromRGBO(182, 255, 59, 0)], const [0, 1]);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// Pinta um gradiente radial elíptico que cabe em [area], como `radial-gradient` do CSS.
void paintEllipseGlow(Canvas canvas, Rect area, List<Color> colors, List<double> stops) {
  if (area.width <= 0 || area.height <= 0) return;
  final radius = area.height / 2;
  final center = area.center;
  final paint = Paint()
    ..shader = RadialGradient(colors: colors, stops: stops).createShader(Rect.fromCircle(center: center, radius: radius));
  canvas.save();
  canvas.translate(center.dx, center.dy);
  canvas.scale(area.width / area.height, 1);
  canvas.translate(-center.dx, -center.dy);
  canvas.drawCircle(center, radius, paint);
  canvas.restore();
}

/// Cabeçalho de tela (`.ah`): ícone ou marca, título, subtítulo e algo no fim.
class AppHeader extends StatelessWidget {
  const AppHeader({super.key, required this.title, this.subtitle, this.leading, this.trailing});

  final String title;
  final String? subtitle;
  final Widget? leading;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    final em = context.em;
    return Row(
      children: [
        if (leading != null) ...[leading!, SizedBox(width: em * .7)],
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Semantics(
                header: true,
                child: Text(
                  title,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: ts(context, size: 1.4, weight: FontWeight.w600, height: 1.15, spacing: -.02),
                ),
              ),
              if (subtitle != null)
                Text(
                  subtitle!,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: ts(context, size: .82, color: context.tk.ink3, height: 1.4),
                ),
            ],
          ),
        ),
        if (trailing != null) ...[SizedBox(width: em * .7), trailing!],
      ],
    );
  }
}

/// Avatar com a inicial do e-mail (`.av`). Sem nome de exibição (DA-04).
class Avatar extends StatelessWidget {
  const Avatar(this.letter, {super.key});

  final String letter;

  @override
  Widget build(BuildContext context) {
    final side = context.em * 2.6;
    return Container(
      width: side,
      height: side,
      alignment: Alignment.center,
      decoration: BoxDecoration(color: context.tk.ik, shape: BoxShape.circle),
      child: Text(letter.toUpperCase(), style: ts(context, weight: FontWeight.w600, color: context.tk.ikFg)),
    );
  }
}

/// Barra de progresso (`.prog`): preenchimento Volt.
class ProgressBar extends StatelessWidget {
  const ProgressBar({super.key, required this.value, required this.label});

  /// De 0 a 1.
  final double value;
  final String label;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final shown = value.isNaN ? 0.0 : value.clamp(0.0, 1.0);
    return Semantics(
      label: label,
      value: '${(shown * 100).round()}%',
      child: ClipRRect(
        borderRadius: BorderRadius.circular(PawnlyRadii.pill),
        child: Container(
          height: context.em * .6,
          color: context.onNight ? const Color.fromRGBO(255, 255, 255, .1) : tk.line,
          alignment: Alignment.centerLeft,
          child: FractionallySizedBox(
            widthFactor: shown,
            heightFactor: 1,
            child: DecoratedBox(
              decoration: BoxDecoration(color: tk.volt, borderRadius: BorderRadius.circular(PawnlyRadii.pill)),
            ),
          ),
        ),
      ),
    );
  }
}

enum FeedbackTone { ok, no, info }

/// Faixa de aviso (`.fb.ok`, `.fb.no`, `.fb.info`).
class FeedbackBar extends StatelessWidget {
  const FeedbackBar(this.text, {super.key, this.tone = FeedbackTone.info, this.icon, this.trailing});

  final String text;
  final FeedbackTone tone;
  final String? icon;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final em = context.em * .92;
    final (background, border, foreground) = switch (tone) {
      FeedbackTone.ok => (tk.volt, null, tk.voltInk),
      FeedbackTone.no => (tk.surf2, tk.line, tk.ink),
      FeedbackTone.info => (tk.surf, tk.surfBrd, tk.ink2),
    };
    return Semantics(
      liveRegion: true,
      child: Container(
        padding: EdgeInsets.symmetric(horizontal: em * .9, vertical: em * .65),
        decoration: BoxDecoration(
          color: background,
          borderRadius: BorderRadius.circular(context.em * PawnlyRadii.feedback),
          border: border == null ? null : Border.all(color: border),
        ),
        child: Row(
          children: [
            if (icon != null) ...[PIcon(icon!, size: em * 1.25, color: foreground), SizedBox(width: em * .6)],
            Expanded(child: Text(text, style: ts(context, size: .92, color: foreground))),
            if (trailing != null) ...[SizedBox(width: em * .6), trailing!],
          ],
        ),
      ),
    );
  }
}

/// Aviso de offline (`.offl`).
class OfflineNotice extends StatelessWidget {
  const OfflineNotice({super.key, this.text});

  final String? text;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final em = context.em * .85;
    return Semantics(
      liveRegion: true,
      child: Container(
        padding: EdgeInsets.symmetric(horizontal: em, vertical: em * .6),
        decoration: BoxDecoration(color: tk.night, borderRadius: BorderRadius.circular(PawnlyRadii.pill)),
        child: Row(
          children: [
            PIcon('wifioff', size: em * 1.2, color: tk.volt),
            SizedBox(width: em * .6),
            Expanded(child: Text(text ?? T.offlineNotice, style: ts(context, size: .85, color: tk.onNight))),
          ],
        ),
      ),
    );
  }
}

/// Título de seção (`.sh`, `.lvlh`): ícone e nome de um lado, um detalhe do outro.
class SectionHeader extends StatelessWidget {
  const SectionHeader(this.title, {super.key, this.icon, this.detail});

  final String title;
  final String? icon;
  final String? detail;

  @override
  Widget build(BuildContext context) {
    final em = context.em;
    return Row(
      children: [
        if (icon != null) ...[PIcon(icon!, size: em * 1.15, color: context.tk.ink3), SizedBox(width: em * .5)],
        Expanded(
          child: Semantics(header: true, child: Text(title, style: ts(context, weight: FontWeight.w600))),
        ),
        if (detail != null) Text(detail!, style: ts(context, size: .85, color: context.tk.ink3)),
      ],
    );
  }
}

/// Título dentro de cartão (`.card h5`): ícone discreto e nome.
class CardTitle extends StatelessWidget {
  const CardTitle(this.title, {super.key, required this.icon, this.detail});

  final String title;
  final String icon;
  final String? detail;

  @override
  Widget build(BuildContext context) {
    final em = context.em;
    return Row(
      children: [
        PIcon(icon, size: em * 1.15, color: context.fgMuted),
        SizedBox(width: em * .55),
        Expanded(child: Text(title, style: ts(context, weight: FontWeight.w600))),
        if (detail != null) Text(detail!, style: ts(context, size: .85, color: context.fgMuted)),
      ],
    );
  }
}

/// Botão de ação da tela inicial (`.abtn`, `.abtn.p`).
class ActionRow extends StatelessWidget {
  const ActionRow({
    super.key,
    required this.icon,
    required this.title,
    required this.detail,
    required this.onTap,
    this.primary = false,
  });

  final String icon;
  final String title;
  final String detail;
  final VoidCallback? onTap;
  final bool primary;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final em = context.em;
    return Tappable(
      onTap: onTap,
      child: Container(
        constraints: const BoxConstraints(minHeight: kTap),
        padding: EdgeInsets.symmetric(horizontal: em * .7, vertical: em * .6),
        decoration: BoxDecoration(
          color: tk.surf,
          borderRadius: BorderRadius.circular(em * PawnlyRadii.action),
          border: Border.all(color: tk.surfBrd),
        ),
        child: Row(
          children: [
            IcoSquare(icon, tone: primary ? IcoTone.ink : IcoTone.volt),
            SizedBox(width: em * .8),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: ts(context, weight: FontWeight.w500, height: 1.25)),
                  Text(detail, style: ts(context, size: .8, color: tk.ink3, height: 1.25)),
                ],
              ),
            ),
            SizedBox(width: em * .8),
            _RoundMark('arrow', filled: primary),
          ],
        ),
      ),
    );
  }
}

/// O círculo no fim de uma linha (`.go`, `.st`).
class _RoundMark extends StatelessWidget {
  const _RoundMark(this.icon, {this.filled = false, this.volt = false, this.bare = false});

  final String icon;
  final bool filled;
  final bool volt;
  final bool bare;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final side = context.em * 2;
    final background = bare ? null : (volt ? tk.volt : (filled ? tk.ik : tk.surf2));
    final foreground = volt ? tk.voltInk : (filled ? tk.ikFg : tk.ink2);
    return Container(
      width: side,
      height: side,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: background,
        shape: BoxShape.circle,
        border: bare || volt || filled ? null : Border.all(color: tk.line),
      ),
      child: PIcon(icon, size: context.em, color: foreground, strokeWidth: volt ? 3 : 2),
    );
  }
}

enum RowState { plain, done, current, locked }

/// Linha de lista (`.les`, com `.done`, `.cur` e `.lock`): lição, variação ou passo.
class ListRow extends StatelessWidget {
  const ListRow({
    super.key,
    required this.title,
    this.detail,
    this.detailIcon,
    this.icon,
    this.number,
    this.state = RowState.plain,
    this.trailingIcon,
    this.onTap,
  });

  final String title;
  final String? detail;
  final String? detailIcon;

  /// Ícone à esquerda. Sem ele, [number] aparece no quadrado (`.n`).
  final String? icon;
  final String? number;
  final RowState state;
  final String? trailingIcon;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final em = context.em;
    final current = state == RowState.current;
    final done = state == RowState.done;
    Widget? leading;
    if (icon != null) {
      leading = IcoSquare(icon!, tone: done ? IcoTone.volt : (current ? IcoTone.ink : IcoTone.ghost));
    } else if (number != null) {
      final side = em * 2.5;
      leading = Container(
        width: side,
        height: side,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: done ? tk.volt : (current ? tk.ik : tk.surf2),
          borderRadius: BorderRadius.circular(em * .85),
          border: done || current ? null : Border.all(color: tk.line),
        ),
        child: done
            ? PIcon('check', size: em, color: tk.voltInk, strokeWidth: 3)
            : Text(number!, style: ts(context, weight: FontWeight.w600, color: current ? tk.ikFg : tk.ink2)),
      );
    }
    final row = Container(
      constraints: const BoxConstraints(minHeight: kTap),
      padding: EdgeInsets.symmetric(horizontal: em * .7, vertical: em * .6),
      decoration: BoxDecoration(
        color: current ? tk.surf2 : tk.surf,
        borderRadius: BorderRadius.circular(em * PawnlyRadii.row),
        border: Border.all(color: current ? tk.ink : tk.surfBrd, width: current ? 1.5 : 1),
      ),
      child: Row(
        children: [
          if (leading != null) ...[leading, SizedBox(width: em * .8)],
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: ts(context, weight: FontWeight.w600, height: 1.2)),
                if (detail != null)
                  Row(
                    children: [
                      if (detailIcon != null) ...[
                        PIcon(detailIcon!, size: em * .8 * 1.05, color: tk.ink3),
                        SizedBox(width: em * .8 * .35),
                      ],
                      Flexible(child: Text(detail!, style: ts(context, size: .8, color: tk.ink3, height: 1.3))),
                    ],
                  ),
              ],
            ),
          ),
          if (trailingIcon != null) ...[
            SizedBox(width: em * .8),
            _RoundMark(trailingIcon!, volt: done, filled: current, bare: state == RowState.locked),
          ],
        ],
      ),
    );
    final faded = Opacity(opacity: state == RowState.locked ? .6 : 1, child: row);
    return onTap == null ? faded : Tappable(onTap: onTap, child: faded);
  }
}

/// Campo de texto em pílula (`.fld`).
class Field extends StatelessWidget {
  const Field({
    super.key,
    required this.controller,
    required this.label,
    this.hint,
    this.obscure = false,
    this.keyboardType,
    this.onSubmitted,
    this.autofillHints,
    this.enabled = true,
  });

  final TextEditingController controller;

  /// Nome acessível do campo.
  final String label;
  final String? hint;
  final bool obscure;
  final TextInputType? keyboardType;
  final ValueChanged<String>? onSubmitted;
  final Iterable<String>? autofillHints;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final em = context.em;
    final border = OutlineInputBorder(
      borderRadius: BorderRadius.circular(PawnlyRadii.pill),
      borderSide: BorderSide(color: tk.surfBrd),
    );
    return Semantics(
      label: label,
      textField: true,
      child: TextField(
        controller: controller,
        enabled: enabled,
        obscureText: obscure,
        keyboardType: keyboardType,
        autocorrect: false,
        enableSuggestions: false,
        autofillHints: autofillHints,
        onSubmitted: onSubmitted,
        style: ts(context),
        cursorColor: tk.ink,
        decoration: InputDecoration(
          isDense: true,
          filled: true,
          fillColor: tk.surf,
          hintText: hint,
          hintStyle: ts(context, color: tk.ink3),
          contentPadding: EdgeInsets.symmetric(horizontal: em * 1.1, vertical: (kTap - em * 1.4) / 2),
          constraints: const BoxConstraints(minHeight: kTap),
          border: border,
          enabledBorder: border,
          disabledBorder: border,
          focusedBorder: border.copyWith(borderSide: BorderSide(color: tk.ink, width: 1.5)),
        ),
      ),
    );
  }
}

/// Um campo com o nome em cima (`.lbl`).
class LabeledField extends StatelessWidget {
  const LabeledField({super.key, required this.label, required this.field, this.note});

  final String label;
  final Widget field;
  final String? note;

  @override
  Widget build(BuildContext context) {
    final em = context.em;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        ExcludeSemantics(child: Text(label, style: ts(context, size: .92, weight: FontWeight.w500))),
        SizedBox(height: em * .35),
        field,
        if (note != null) ...[
          SizedBox(height: em * .35),
          Text(note!, style: ts(context, size: .83, color: context.tk.ink3)),
        ],
      ],
    );
  }
}

/// Interruptor (`.sw`), para "Tenho 13 anos ou mais".
class SwitchRow extends StatelessWidget {
  const SwitchRow({super.key, required this.label, required this.value, required this.onChanged});

  final String label;
  final bool value;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final em = context.em;
    final still = MediaQuery.disableAnimationsOf(context);
    return Semantics(
      toggled: value,
      label: label,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () => onChanged(!value),
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: kTap),
          child: Row(
            children: [
              AnimatedContainer(
                duration: still ? Duration.zero : const Duration(milliseconds: 200),
                width: em * 3.4,
                height: em * 2,
                padding: EdgeInsets.all(em * .2),
                alignment: value ? Alignment.centerRight : Alignment.centerLeft,
                decoration: BoxDecoration(color: value ? tk.ink : tk.line, borderRadius: BorderRadius.circular(PawnlyRadii.pill)),
                child: Container(
                  width: em * 1.6,
                  height: em * 1.6,
                  decoration: BoxDecoration(color: value ? tk.volt : tk.chip, shape: BoxShape.circle),
                ),
              ),
              SizedBox(width: em * .7),
              Expanded(child: ExcludeSemantics(child: Text(label, style: ts(context, height: 1.25)))),
            ],
          ),
        ),
      ),
    );
  }
}

/// Seletor em segmentos (`.seg`).
class Segmented<V> extends StatelessWidget {
  const Segmented({super.key, required this.options, required this.value, required this.onChanged, required this.label});

  final List<(V, String)> options;
  final V value;
  final ValueChanged<V> onChanged;
  final String label;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final em = context.em;
    return Semantics(
      label: label,
      container: true,
      child: Container(
        padding: EdgeInsets.all(em * .3),
        decoration: BoxDecoration(
          color: tk.surf,
          borderRadius: BorderRadius.circular(PawnlyRadii.pill),
          border: Border.all(color: tk.surfBrd),
        ),
        child: Row(
          children: [
            for (final (index, (option, text)) in options.indexed) ...[
              if (index > 0) SizedBox(width: em * .3),
              Expanded(
                child: Tappable(
                  onTap: () => onChanged(option),
                  selected: option == value,
                  child: Container(
                    constraints: const BoxConstraints(minHeight: kTap),
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: option == value ? tk.ink : null,
                      borderRadius: BorderRadius.circular(PawnlyRadii.pill),
                    ),
                    child: Text(
                      text,
                      style: ts(context, size: .9, weight: FontWeight.w500, color: option == value ? tk.bg : tk.ink2),
                    ),
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// Os oito níveis da CPU (`.lvl`): o escolhido fica Volt. Em tela estreita viram duas linhas de quatro.
class LevelPicker extends StatelessWidget {
  const LevelPicker({super.key, required this.value, required this.onChanged, required this.names});

  final int value;
  final ValueChanged<int>? onChanged;
  final List<String> names;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final em = context.em;
    return LayoutBuilder(
      builder: (context, box) {
        final gap = em * .25;
        final perRow = (box.maxWidth - gap * 7) / 8 >= kTap ? 8 : 4;
        final side = (box.maxWidth - gap * (perRow - 1)) / perRow;
        return Wrap(
          spacing: gap,
          runSpacing: gap,
          children: [
            for (var level = 1; level <= names.length; level++)
              SizedBox(
                width: side,
                child: Tappable(
                  onTap: onChanged == null ? null : () => onChanged!(level),
                  label: T.levelOption(level, names[level - 1]),
                  selected: level == value,
                  child: Container(
                    height: kTap,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: level == value ? tk.volt : tk.surf,
                      borderRadius: BorderRadius.circular(PawnlyRadii.pill),
                      border: level == value ? null : Border.all(color: tk.surfBrd),
                    ),
                    child: ExcludeSemantics(
                      child: Text(
                        '$level',
                        style: ts(context, size: .9, weight: FontWeight.w600, color: level == value ? tk.voltInk : tk.ink2),
                      ),
                    ),
                  ),
                ),
              ),
          ],
        );
      },
    );
  }
}

/// A lista de lances (`.mv`): pares numerados, com o último destacado em Volt (`.cur`).
class MoveList extends StatelessWidget {
  const MoveList(this.sans, {super.key});

  /// Os lances já com as letras PT-BR.
  final List<String> sans;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final em = context.em * .88;
    final plain = ts(context, size: .88, color: tk.ink2);
    final spoken = [
      for (var i = 0; i < sans.length; i++) i.isEven ? '${i ~/ 2 + 1}. ${sans[i]}' : sans[i],
    ].join(' ');
    return Semantics(
      label: T.movesLabel(spoken),
      child: ExcludeSemantics(
        child: Wrap(
          spacing: em * .5,
          runSpacing: em * .3,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            PIcon('list', size: em * 1.2, color: tk.ink3),
            if (sans.isEmpty) Text(T.noMovesYet, style: plain),
            for (var i = 0; i < sans.length; i++) ...[
              if (i.isEven) Text('${i ~/ 2 + 1}.', style: plain.copyWith(fontWeight: FontWeight.w600, color: tk.ink)),
              if (i == sans.length - 1)
                Container(
                  padding: EdgeInsets.symmetric(horizontal: em * .55),
                  decoration: BoxDecoration(color: tk.volt, borderRadius: BorderRadius.circular(PawnlyRadii.pill)),
                  child: Text(sans[i], style: plain.copyWith(fontWeight: FontWeight.w600, color: tk.voltInk)),
                )
              else
                Text(sans[i], style: plain),
            ],
          ],
        ),
      ),
    );
  }
}

/// A semana no cartão da sequência (`.week`): 7 dias, de segunda a domingo.
class WeekRow extends StatelessWidget {
  const WeekRow({super.key, required this.days});

  /// Para cada dia: (ativo, é hoje).
  final List<({bool active, bool today})> days;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final em = context.em * .72;
    final count = days.where((day) => day.active).length;
    return Semantics(
      label: T.weekLabel(count),
      child: ExcludeSemantics(
        child: Row(
          children: [
            for (final (index, day) in days.indexed)
              Expanded(
                child: Column(
                  children: [
                    Text(T.weekdays[index % 7], style: ts(context, size: .72, color: tk.onNight2)),
                    SizedBox(height: em * .3),
                    Container(
                      key: ValueKey('week-$index-${day.active ? 'on' : 'off'}'),
                      width: em * 2.1,
                      height: em * 2.1,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: day.active ? tk.volt : null,
                        shape: BoxShape.circle,
                        border: day.active
                            ? null
                            : Border.all(
                                color: day.today ? tk.onNight : const Color.fromRGBO(255, 255, 255, .25),
                                width: 1.5,
                              ),
                      ),
                      child: day.active ? PIcon('check', size: em * 1.1, color: tk.voltInk, strokeWidth: 3) : null,
                    ),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}

/// O calendário de atividade (`.cal`): 7 colunas, dia ativo em Volt, hoje com contorno.
class ActivityCalendar extends StatelessWidget {
  const ActivityCalendar({super.key, required this.days});

  /// Do mais antigo até hoje: `true` para dia com atividade.
  final List<bool> days;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final em = context.em;
    final active = days.where((day) => day).length;
    return Semantics(
      label: T.calendarLabel(active, days.length),
      child: ExcludeSemantics(
        child: ConstrainedBox(
          constraints: BoxConstraints(maxWidth: em * 17.5),
          child: LayoutBuilder(
            builder: (context, box) {
              final gap = em * .4;
              final side = (box.maxWidth - gap * 6) / 7;
              return Wrap(
                spacing: gap,
                runSpacing: gap,
                children: [
                  for (final (index, on) in days.indexed)
                    Container(
                      width: side,
                      height: side,
                      decoration: BoxDecoration(
                        color: on ? tk.volt : (index == days.length - 1 ? null : tk.line),
                        borderRadius: BorderRadius.circular(em * .5),
                        border: !on && index == days.length - 1 ? Border.all(color: tk.ink, width: 1.5) : null,
                      ),
                    ),
                ],
              );
            },
          ),
        ),
      ),
    );
  }
}

/// Carregando (`.load`): três pontos e uma frase.
class Loading extends StatelessWidget {
  const Loading({super.key});

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final em = context.em;
    return Semantics(
      liveRegion: true,
      child: Padding(
        padding: EdgeInsets.symmetric(vertical: em * 2.4),
        child: Column(
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                for (final opacity in const [.3, .55, .8])
                  Container(
                    width: em * .6,
                    height: em * .6,
                    margin: EdgeInsets.symmetric(horizontal: em * .22),
                    decoration: BoxDecoration(color: tk.ink3.withValues(alpha: opacity), shape: BoxShape.circle),
                  ),
              ],
            ),
            SizedBox(height: em * .8),
            Text(T.loading, style: ts(context, size: .92, color: tk.ink3)),
          ],
        ),
      ),
    );
  }
}

/// Falha de carga: a frase e "Tentar de novo" (UI-08).
class LoadError extends StatelessWidget {
  const LoadError({super.key, required this.onRetry, this.text});

  final VoidCallback onRetry;
  final String? text;

  @override
  Widget build(BuildContext context) {
    final em = context.em;
    return Padding(
      padding: EdgeInsets.symmetric(vertical: em * 1.6),
      child: Column(
        children: [
          Semantics(
            liveRegion: true,
            child: Text(
              text ?? T.loadError,
              textAlign: TextAlign.center,
              style: ts(context, size: .92, color: context.tk.ink3),
            ),
          ),
          SizedBox(height: em * .8),
          PButton(T.retry, icon: 'sync', ghost: true, onPressed: onRetry),
        ],
      ),
    );
  }
}

/// Carrega algo e mostra carregando, erro com "Tentar de novo" ou o conteúdo.
class Loader<V> extends StatefulWidget {
  const Loader({super.key, required this.load, required this.builder, this.onRetry});

  final Future<V> Function() load;
  final Widget Function(BuildContext context, V value) builder;

  /// Chamado antes de tentar de novo (para esquecer o que estava em memória).
  final VoidCallback? onRetry;

  @override
  State<Loader<V>> createState() => _LoaderState<V>();
}

class _LoaderState<V> extends State<Loader<V>> {
  late Future<V> _future = widget.load();

  void _retry() {
    widget.onRetry?.call();
    setState(() => _future = widget.load());
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<V>(
    future: _future,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) return const Loading();
      if (snapshot.hasError) return LoadError(onRetry: _retry);
      return widget.builder(context, snapshot.data as V);
    },
  );
}

/// As quatro abas do app, como no protótipo.
enum AppTab {
  inicio('home', T.tabHome),
  trilha('trail', T.tabTrail),
  treinar('target', T.tabTrain),
  progresso('chart', T.tabProgress);

  const AppTab(this.icon, this.label);
  final String icon;
  final String label;
}

/// A barra de abas (`.tabs`): pílula de vidro no rodapé.
class TabsBar extends StatelessWidget {
  const TabsBar({super.key, required this.current, required this.onSelect});

  final AppTab current;
  final ValueChanged<AppTab> onSelect;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final em = context.em;
    final radius = BorderRadius.circular(PawnlyRadii.pill);
    return Semantics(
      label: T.tabsLabel,
      container: true,
      child: DecoratedBox(
        decoration: BoxDecoration(
          borderRadius: radius,
          boxShadow: [
            BoxShadow(
              color: const Color.fromRGBO(14, 14, 16, .5),
              offset: Offset(0, em * 1.2),
              blurRadius: em * 2,
              spreadRadius: -em * 1.1,
            ),
          ],
        ),
        child: ClipRRect(
          borderRadius: radius,
          child: BackdropFilter(
            filter: ImageFilter.blur(sigmaX: 14, sigmaY: 14),
            child: Container(
              padding: EdgeInsets.all(em * .3),
              decoration: BoxDecoration(color: tk.navUp, borderRadius: radius, border: Border.all(color: tk.surfBrd)),
              child: Row(
                children: [
                  for (final tab in AppTab.values)
                    Expanded(
                      child: Tappable(
                        key: ValueKey('tab-${tab.name}'),
                        onTap: () => onSelect(tab),
                        selected: tab == current,
                        child: Container(
                          constraints: const BoxConstraints(minHeight: kTap),
                          padding: EdgeInsets.symmetric(vertical: em * .25),
                          decoration: BoxDecoration(
                            color: tab == current ? tk.surf2 : null,
                            borderRadius: radius,
                            boxShadow: tab == current
                                ? [
                                    BoxShadow(
                                      color: const Color.fromRGBO(14, 14, 16, .4),
                                      offset: Offset(0, em * .5),
                                      blurRadius: em,
                                      spreadRadius: -em * .5,
                                    ),
                                  ]
                                : null,
                          ),
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              PIcon(tab.icon, size: em * .72 * 1.95, color: tk.ink),
                              SizedBox(height: em * .72 * .12),
                              Text(
                                tab.label,
                                maxLines: 1,
                                style: ts(
                                  context,
                                  size: .72,
                                  weight: tab == current ? FontWeight.w600 : FontWeight.w500,
                                  height: 1.2,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// O chão do app (`.shell`): `--app-bg` com os dois halos Volt nos cantos.
class ShellBackground extends StatelessWidget {
  const ShellBackground({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => ColoredBox(
    color: context.tk.appBg,
    child: CustomPaint(painter: _ShellHaloPainter(context.tk), child: child),
  );
}

class _ShellHaloPainter extends CustomPainter {
  _ShellHaloPainter(this.tokens);

  final PawnlyTokens tokens;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.save();
    canvas.clipRect(Offset.zero & size);
    // radial-gradient(120% 46% at 100% 0, var(--halo3), transparent 62%)
    paintEllipseGlow(
      canvas,
      Rect.fromCenter(center: Offset(size.width, 0), width: size.width * 2.4, height: size.height * .92),
      [tokens.halo3, tokens.halo3.withValues(alpha: 0)],
      const [0, .62],
    );
    // radial-gradient(90% 40% at 0 100%, var(--halo2), transparent 60%)
    paintEllipseGlow(
      canvas,
      Rect.fromCenter(center: Offset(0, size.height), width: size.width * 1.8, height: size.height * .8),
      [tokens.halo2, tokens.halo2.withValues(alpha: 0)],
      const [0, .6],
    );
    canvas.restore();
  }

  @override
  bool shouldRepaint(_ShellHaloPainter oldDelegate) => oldDelegate.tokens != tokens;
}

/// Uma tela do app: o chão, o conteúdo em coluna com rolagem e, se pedido, as abas no rodapé.
class PawnlyPage extends StatelessWidget {
  const PawnlyPage({super.key, required this.children, this.tab, this.onSelectTab, this.bleed = const {}});

  final List<Widget> children;

  /// Com aba, a barra de abas aparece no rodapé com esta marcada.
  final AppTab? tab;
  final ValueChanged<AppTab>? onSelectTab;

  /// Índices dos filhos que vão de borda a borda (o tabuleiro, DA-13).
  final Set<int> bleed;

  @override
  Widget build(BuildContext context) {
    final em = context.em;
    final pad = em * 1.2;
    final safe = MediaQuery.paddingOf(context);
    final hasTabs = tab != null;
    return ShellBackground(
      child: Stack(
        children: [
          Positioned.fill(
            child: SingleChildScrollView(
              padding: EdgeInsets.only(
                top: safe.top + em * .9,
                bottom: safe.bottom + (hasTabs ? em * 6.6 : em * 1.7) + MediaQuery.viewInsetsOf(context).bottom,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  for (final (index, child) in children.indexed) ...[
                    if (index > 0) SizedBox(height: em * .85),
                    bleed.contains(index) ? child : Padding(padding: EdgeInsets.symmetric(horizontal: pad), child: child),
                  ],
                ],
              ),
            ),
          ),
          if (hasTabs)
            Positioned(
              left: em,
              right: em,
              bottom: safe.bottom + em,
              child: Center(
                child: ConstrainedBox(
                  constraints: BoxConstraints(maxWidth: em * 30),
                  child: TabsBar(current: tab!, onSelect: onSelectTab ?? (_) {}),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
