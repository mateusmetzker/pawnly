
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../l10n/texts.dart';
import '../theme/tokens.dart';
import 'icon_shapes.dart';
import '../pip/pip.dart';
import 'theme.dart';

/// Os componentes do design system no app, com os mesmos nomes de classe do protótipo e da web
/// (`apps/web/src/styles/components.css`) nos comentários. Medidas em `em`.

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

/// A marca do Pawnly (`.mk`): o peão em tinta.
class Mark extends StatelessWidget {
  const Mark({super.key, this.size});

  final double? size;

  @override
  Widget build(BuildContext context) {
    final side = size ?? context.em * 2;
    // O mesmo recorte da web: um quadro de 140 de altura, começando 8 acima.
    final escala = side / 140;
    final largura = 120 * escala;
    return ExcludeSemantics(
      child: SizedBox(
        width: side,
        height: side,
        child: Stack(
          clipBehavior: Clip.none,
          children: [
            Positioned(
              left: (side - largura) / 2,
              top: 8 * escala,
              width: largura,
              height: 132 * escala,
              child: Stack(
                clipBehavior: Clip.none,
                children: [
                  PipLayer('base', width: largura),
                  PipLayer('olhos-feliz', width: largura),
                  PipLayer('rosto-feliz', width: largura),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

enum IcoTone { soft, ink, ghost }

/// Quadrado de ícone (`.ico`, `.ico.k`, `.ico.g`).
class IcoSquare extends StatelessWidget {
  const IcoSquare(this.icon, {super.key, this.tone = IcoTone.soft, this.size = 2.5});

  final String icon;
  final IcoTone tone;

  /// Lado em `em`.
  final double size;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final side = context.em * size;
    final (background, foreground) = switch (tone) {
      IcoTone.soft => (tk.soft, tk.ink),
      IcoTone.ink => (tk.ik, tk.ikFg),
      IcoTone.ghost => (tk.soft, tk.ink2),
    };
    return Container(
      width: side,
      height: side,
      alignment: Alignment.center,
      decoration: BoxDecoration(color: background, borderRadius: BorderRadius.circular(4)),
      child: PIcon(icon, size: side / 2, color: foreground),
    );
  }
}

/// Etiqueta (`.pill`, `.pill.v`).
class Pill extends StatelessWidget {
  const Pill(this.text, {super.key, this.icon, this.accent = false});

  final String text;
  final String? icon;
  final bool accent;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final em = context.em;
    final foreground = accent ? tk.ink : tk.ink2;
    return Container(
      padding: EdgeInsets.symmetric(horizontal: em * .8 * .82, vertical: em * .3 * .82),
      decoration: BoxDecoration(color: accent ? tk.wash : tk.soft, borderRadius: BorderRadius.circular(em * .5)),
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
        // Apertar encosta o botão na sombra.
        child: AnimatedSlide(
          offset: _down && !still ? const Offset(.008, .05) : Offset.zero,
          duration: const Duration(milliseconds: 120),
          curve: kEase,
          child: Opacity(opacity: widget.onTap == null ? .5 : 1, child: widget.child),
        ),
      ),
    );
  }
}

/// Botão (`.pbtn`): pílula com contorno e sombra de adesivo; claro com [ghost]. [arrow] põe a seta no fim.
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
    final foreground = ghost ? tk.ink : tk.onCy;
    final side = compact ? em * .6 : (em * 1.1).clamp(22.0, double.infinity);
    return Tappable(
      onTap: onPressed,
      child: Container(
        constraints: const BoxConstraints(minHeight: kTap),
        padding: EdgeInsets.symmetric(horizontal: side),
        decoration: BoxDecoration(
          color: ghost ? tk.surf : tk.cy,
          borderRadius: BorderRadius.circular(PawnlyRadii.button),
          border: Border.all(color: tk.traco, width: 2),
          boxShadow: onPressed == null ? null : stickerShadow(tk),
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
                style: ts(context, weight: FontWeight.w800, color: foreground),
              ),
            ),
            if (arrow) ...[SizedBox(width: em * .5), PIcon('arrow', size: em, color: foreground)],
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
        decoration: BoxDecoration(color: tk.soft, shape: BoxShape.circle),
        child: PIcon(icon, size: context.em * 1.25, color: tk.ink),
      ),
    );
  }
}

/// Cartão (`.card`): branco com anel fino. Com [night] (`.card.n`) o conteúdo sabe que está no
/// cartão de destaque.
class GlassCard extends StatelessWidget {
  const GlassCard({super.key, required this.child, this.night = false, this.padding});

  final Widget child;
  final bool night;
  final EdgeInsets? padding;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final em = context.em;
    final card = Container(
      decoration: BoxDecoration(
        color: night ? tk.night : tk.surf,
        borderRadius: BorderRadius.circular(PawnlyRadii.card),
        boxShadow: ringShadow(tk),
      ),
      child: Padding(
        padding: padding ?? EdgeInsets.symmetric(horizontal: em * 1.1, vertical: em),
        child: child,
      ),
    );
    if (!night) return card;
    return Pawnly(tokens: tk, em: em, night: true, child: card);
  }
}

/// Ocupa sempre o tamanho do maior entre [child] e [others] e mostra só [child]: o que está em volta
/// não se mexe quando o texto troca. Os [others] não aparecem, nem para o leitor de tela.
class ReserveSize extends StatelessWidget {
  const ReserveSize({super.key, required this.child, required this.others, this.alignment = AlignmentDirectional.topStart, this.sizing = StackFit.loose});

  final Widget child;
  final List<Widget> others;
  final AlignmentGeometry alignment;
  final StackFit sizing;

  @override
  Widget build(BuildContext context) => IndexedStack(index: 0, alignment: alignment, sizing: sizing, children: [child, ...others]);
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
                  style: ts(context, size: 1.4, weight: FontWeight.w800, height: 1.15, spacing: -.015).copyWith(fontFamily: kDisplayFamily),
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
      child: Text(letter.toUpperCase(), style: ts(context, weight: FontWeight.w500, color: context.tk.ikFg)),
    );
  }
}

/// Barra de progresso (`.prog`): preenchimento ciano.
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
          color: tk.line,
          alignment: Alignment.centerLeft,
          child: FractionallySizedBox(
            widthFactor: shown,
            heightFactor: 1,
            child: DecoratedBox(
              decoration: BoxDecoration(color: tk.cy, borderRadius: BorderRadius.circular(PawnlyRadii.pill)),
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
    final (background, foreground) = switch (tone) {
      FeedbackTone.ok => (tk.wash, tk.ink),
      FeedbackTone.no => (tk.soft, tk.ink),
      FeedbackTone.info => (tk.surf, tk.ink2),
    };
    return Semantics(
      liveRegion: true,
      child: Container(
        padding: EdgeInsets.symmetric(horizontal: em * .9, vertical: em * .65),
        decoration: BoxDecoration(
          color: background,
          borderRadius: BorderRadius.circular(PawnlyRadii.feedback),
          boxShadow: tone == FeedbackTone.info ? ringShadow(tk) : null,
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
        decoration: BoxDecoration(color: tk.soot, borderRadius: BorderRadius.circular(PawnlyRadii.card)),
        child: Row(
          children: [
            PIcon('wifioff', size: em * 1.2, color: tk.cy),
            SizedBox(width: em * .6),
            Expanded(child: Text(text ?? T.offlineNotice, style: ts(context, size: .85, color: tk.onSoot))),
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
          child: Semantics(header: true, child: Text(title, style: ts(context, weight: FontWeight.w500))),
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
        Expanded(child: Text(title, style: ts(context, weight: FontWeight.w500))),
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
        decoration: primary
            ? BoxDecoration(
                color: tk.lataoW,
                borderRadius: BorderRadius.circular(PawnlyRadii.action),
                border: Border.all(color: tk.traco, width: 2),
                boxShadow: stickerShadow(tk, 4),
              )
            : BoxDecoration(border: Border(bottom: BorderSide(color: tk.line, width: 2))),
        child: Row(
          children: [
            IcoSquare(icon, tone: primary ? IcoTone.ink : IcoTone.soft),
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
            _RoundMark('arrow', accent: primary),
          ],
        ),
      ),
    );
  }
}

/// O círculo no fim de uma linha (`.go`, `.st`).
class _RoundMark extends StatelessWidget {
  const _RoundMark(this.icon, {this.filled = false, this.accent = false, this.done = false, this.bare = false});

  final String icon;
  final bool filled;
  final bool accent;
  final bool done;
  final bool bare;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final side = context.em * 2;
    final (background, foreground) = accent
        ? (tk.cy, tk.onCy)
        : filled
        ? (tk.soot, tk.onSoot)
        : done
        ? (tk.soft2, tk.ink)
        : (tk.soft, tk.ink2);
    return Container(
      width: side,
      height: side,
      alignment: Alignment.center,
      decoration: BoxDecoration(color: bare ? null : background, shape: BoxShape.circle),
      child: PIcon(icon, size: context.em, color: bare ? tk.ink2 : foreground, strokeWidth: done ? 2.2 : 1.5),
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
      leading = IcoSquare(icon!, tone: done ? IcoTone.soft : (current ? IcoTone.ink : IcoTone.ghost));
    } else if (number != null) {
      final side = em * 2.5;
      leading = Container(
        width: side,
        height: side,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: done ? tk.soft2 : (current ? tk.soot : tk.soft),
          borderRadius: BorderRadius.circular(4),
        ),
        child: done
            ? PIcon('check', size: em, color: tk.ink, strokeWidth: 2.2)
            : Text(number!, style: ts(context, weight: FontWeight.w500, color: current ? tk.onSoot : tk.ink2)),
      );
    }
    final row = Container(
      constraints: const BoxConstraints(minHeight: kTap),
      padding: EdgeInsets.symmetric(horizontal: em * .7, vertical: em * .6),
      decoration: BoxDecoration(
        color: tk.surf,
        borderRadius: BorderRadius.circular(PawnlyRadii.row),
        boxShadow: current ? [BoxShadow(color: tk.cy, spreadRadius: 1.5)] : ringShadow(tk),
      ),
      child: Row(
        children: [
          if (leading != null) ...[leading, SizedBox(width: em * .8)],
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: ts(context, weight: FontWeight.w500, height: 1.2)),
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
            _RoundMark(trailingIcon!, done: done, filled: current, bare: state == RowState.locked),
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
      borderRadius: BorderRadius.circular(PawnlyRadii.field),
      borderSide: BorderSide(color: tk.brd2),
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
          focusedBorder: border.copyWith(borderSide: BorderSide(color: tk.cy, width: 2)),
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
                decoration: BoxDecoration(color: value ? tk.soot : tk.line, borderRadius: BorderRadius.circular(PawnlyRadii.pill)),
                child: Container(
                  width: em * 1.6,
                  height: em * 1.6,
                  decoration: BoxDecoration(color: tk.surf, shape: BoxShape.circle),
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
          color: tk.soft,
          borderRadius: BorderRadius.circular(12),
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
                      color: option == value ? tk.surf : null,
                      borderRadius: BorderRadius.circular(9),
                      boxShadow: option == value ? ringShadow(tk) : null,
                    ),
                    child: Text(
                      text,
                      style: ts(context, size: .9, weight: FontWeight.w500, color: option == value ? tk.ink : tk.ink2),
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

/// Os oito adversários pelo rating (`.lvl`), em duas linhas de quatro: o escolhido fica em tinta.
class LevelPicker extends StatelessWidget {
  const LevelPicker({super.key, required this.value, required this.onChanged, required this.labels});

  final int value;
  final ValueChanged<int>? onChanged;
  final List<String> labels;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final em = context.em;
    return LayoutBuilder(
      builder: (context, box) {
        final gap = em * .25;
        const perRow = 4;
        final side = (box.maxWidth - gap * (perRow - 1)) / perRow;
        return Wrap(
          spacing: gap,
          runSpacing: gap,
          children: [
            for (var level = 1; level <= labels.length; level++)
              SizedBox(
                width: side,
                child: Tappable(
                  onTap: onChanged == null ? null : () => onChanged!(level),
                  label: T.levelOption(labels[level - 1]),
                  selected: level == value,
                  child: Container(
                    height: kTap,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: level == value ? tk.soot : tk.soft,
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: ExcludeSemantics(
                      child: Text(
                        labels[level - 1],
                        style: ts(context, size: .9, weight: FontWeight.w500, color: level == value ? tk.onSoot : tk.ink2),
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

/// A lista de lances (`.mv`): pares numerados, com o último destacado (`.cur`).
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
              if (i.isEven) Text('${i ~/ 2 + 1}.', style: plain.copyWith(fontWeight: FontWeight.w500, color: tk.ink)),
              if (i == sans.length - 1)
                Container(
                  padding: EdgeInsets.symmetric(horizontal: em * .55),
                  decoration: BoxDecoration(color: tk.wash, borderRadius: BorderRadius.circular(4)),
                  child: Text(sans[i], style: plain.copyWith(fontWeight: FontWeight.w500, color: tk.ink)),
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
                    Text(T.weekdays[index % 7], style: ts(context, size: .72, color: tk.ink2)),
                    SizedBox(height: em * .3),
                    Container(
                      key: ValueKey('week-$index-${day.active ? 'on' : 'off'}'),
                      width: em * 2.1,
                      height: em * 2.1,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: day.active ? tk.soot : null,
                        shape: BoxShape.circle,
                        border: day.active
                            ? null
                            : Border.all(
                                color: day.today ? tk.ink : tk.brd2,
                                width: 1.5,
                              ),
                      ),
                      child: day.active ? PIcon('check', size: em * 1.1, color: tk.onSoot, strokeWidth: 2.2) : null,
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

/// O calendário de atividade (`.cal`): 7 colunas, dia ativo em tinta, hoje com contorno.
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
                        color: on ? tk.soot : (index == days.length - 1 ? null : tk.line),
                        borderRadius: BorderRadius.circular(4),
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
    final radius = BorderRadius.circular(em * .5);
    const ebony = Color(0xFF241A2B);
    const muted = Color(0xFFD5C9D8);
    return Semantics(
      label: T.tabsLabel,
      container: true,
      child: Container(
        padding: EdgeInsets.fromLTRB(em * .5, em * .4, em * .5, em * .4 + MediaQuery.paddingOf(context).bottom),
        color: ebony,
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
                    decoration: BoxDecoration(color: tab == current ? tk.latao : null, borderRadius: radius),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        PIcon(tab.icon, size: em * .72 * 1.95, color: tab == current ? ebony : muted),
                        SizedBox(height: em * .72 * .12),
                        Text(
                          tab.label,
                          maxLines: 1,
                          style: ts(
                            context,
                            size: .72,
                            weight: FontWeight.w700,
                            color: tab == current ? ebony : muted,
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
    );
  }
}

/// O chão do app (`.shell`): `--app-bg`, liso.
class ShellBackground extends StatelessWidget {
  const ShellBackground({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => ColoredBox(color: context.tk.appBg, child: child);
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
    // Os ícones da barra de status contrastam com o chão, também quando o tema não é o do aparelho.
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: context.tk.dark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
      child: ShellBackground(
      child: Stack(
        children: [
          // A rolagem começa abaixo da barra de status: nada passa por baixo dela.
          Positioned.fill(
            top: safe.top,
            child: SingleChildScrollView(
              padding: EdgeInsets.only(
                top: em * .9,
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
              left: 0,
              right: 0,
              bottom: 0,
              child: TabsBar(current: tab!, onSelect: onSelectTab ?? (_) {}),
            ),
        ],
      ),
      ),
    );
  }
}
