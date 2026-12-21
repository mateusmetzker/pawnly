import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../l10n/texts.dart';
import '../theme/tokens.dart';
import '../ui/kit.dart';
import '../ui/theme.dart';
import 'piece_shapes.dart';

const String _files = 'abcdefgh';

String _paint(String attribute, Color color) {
  final hex = (color.toARGB32() & 0xFFFFFF).toRadixString(16).padLeft(6, '0');
  final opacity = color.a >= 1 ? '' : ' $attribute-opacity="${color.a.toStringAsFixed(3)}"';
  return '$attribute="#$hex"$opacity';
}

/// O SVG de uma peça (`wp`, `bk`...), com as mesmas formas da web e as cores do tema.
String pieceSvg(String code, PawnlyTokens tokens) {
  final white = code[0] == 'w';
  final fill = white ? tokens.pcL : tokens.pcD;
  final stroke = white ? tokens.pcStroke : tokens.pcDStroke;
  final buffer = StringBuffer('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">');
  for (final (cls, tag, attrs) in kPieceShapes[code[1]]!) {
    final style = switch (cls) {
      'cf' => '${_paint('fill', fill)} ${_paint('stroke', stroke)} stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"',
      'cl' => 'fill="none" ${_paint('stroke', stroke)} stroke-width="1.5" stroke-linecap="round"',
      _ => _paint('fill', stroke),
    };
    buffer.write('<$tag $attrs $style/>');
  }
  buffer.write('</svg>');
  return buffer.toString();
}

/// O desenho de uma peça.
class PieceView extends StatelessWidget {
  const PieceView(this.code, {super.key, required this.size});

  final String code;
  final double size;

  @override
  Widget build(BuildContext context) => SvgPicture.string(pieceSvg(code, context.tk), width: size, height: size);
}

/// O tabuleiro do Pawnly. É um componente controlado: desenha as [pieces] que recebe e avisa a
/// tentativa de lance em [onMove]; nunca muda a posição sozinho. Quem decide se o lance vale são
/// as regras (`Position.play`).
///
/// A pessoa toca na peça e depois na casa de destino. Com [isPromotion], a tela pergunta a peça.
class ChessBoard extends StatefulWidget {
  const ChessBoard({
    super.key,
    required this.pieces,
    this.orientation = 'white',
    this.movable,
    this.dests = const {},
    this.lastMove,
    this.target,
    this.arrow,
    this.onMove,
    this.isPromotion,
    this.label,
  });

  /// Casa -> peça (`wp`, `bk`...).
  final Map<String, String> pieces;

  /// De que lado a pessoa vê o tabuleiro: `white` ou `black`.
  final String orientation;

  /// A cor (`w` ou `b`) das peças que a pessoa pode mexer agora, ou `null` com o tabuleiro parado.
  final String? movable;

  /// Casa de origem -> destinos legais, para marcar as casas possíveis.
  final Map<String, Set<String>> dests;

  /// O último lance, em UCI: as duas casas ficam destacadas e a peça desliza até o destino.
  final String? lastMove;

  /// Uma casa apontada pela dica.
  final String? target;

  /// Uma seta, em UCI (a dica da partida).
  final String? arrow;

  /// A tentativa de lance, em UCI. Pode ser ilegal: a tela devolve a peça e explica.
  final ValueChanged<String>? onMove;
  final bool Function(String from, String to)? isPromotion;
  final String? label;

  @override
  State<ChessBoard> createState() => _ChessBoardState();
}

class _ChessBoardState extends State<ChessBoard> {
  String? _selected;
  ({String from, String to})? _promoting;

  bool get _flipped => widget.orientation == 'black';

  @override
  void didUpdateWidget(ChessBoard oldWidget) {
    super.didUpdateWidget(oldWidget);
    // Posição nova ou tabuleiro parado: a escolha anterior não vale mais.
    if (!_samePieces(oldWidget.pieces, widget.pieces) || widget.movable != oldWidget.movable) {
      _selected = null;
      _promoting = null;
    }
  }

  static bool _samePieces(Map<String, String> a, Map<String, String> b) {
    if (a.length != b.length) return false;
    for (final entry in a.entries) {
      if (b[entry.key] != entry.value) return false;
    }
    return true;
  }

  /// Coluna e linha da casa na tela (0,0 é o canto de cima à esquerda).
  (int, int) _cell(String square) {
    final file = square.codeUnitAt(0) - 97;
    final rank = int.parse(square[1]) - 1;
    return _flipped ? (7 - file, rank) : (file, 7 - rank);
  }

  String _squareAt(int col, int row) => _flipped ? '${_files[7 - col]}${row + 1}' : '${_files[col]}${8 - row}';

  bool _mine(String square) => widget.movable != null && widget.pieces[square]?.startsWith(widget.movable!) == true;

  void _tap(String square) {
    if (widget.onMove == null || widget.movable == null || _promoting != null) return;
    final from = _selected;
    if (from == null) {
      if (_mine(square)) setState(() => _selected = square);
      return;
    }
    if (square == from) {
      setState(() => _selected = null);
      return;
    }
    if (_mine(square)) {
      setState(() => _selected = square);
      return;
    }
    if (widget.isPromotion?.call(from, square) ?? false) {
      setState(() => _promoting = (from: from, to: square));
      return;
    }
    setState(() => _selected = null);
    widget.onMove!('$from$square');
  }

  void _promote(String? piece) {
    final move = _promoting;
    setState(() {
      _promoting = null;
      _selected = null;
    });
    if (move != null && piece != null) widget.onMove?.call('${move.from}${move.to}$piece');
  }

  String _squareLabel(String square) {
    final piece = widget.pieces[square];
    final name = piece == null ? T.squareEmpty(square) : T.squarePiece(square, T.pieceNames[piece]!);
    final selected = _selected;
    return selected != null && (widget.dests[selected]?.contains(square) ?? false) ? T.squareDest(name) : name;
  }

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final still = MediaQuery.disableAnimationsOf(context);
    return LayoutBuilder(
      builder: (context, box) {
        final side = box.maxWidth;
        final cell = side / 8;
        final last = widget.lastMove;
        final lastFrom = last?.substring(0, 2);
        final lastTo = last?.substring(2, 4);
        final selected = _selected;
        return Semantics(
          label: widget.label ?? T.boardLabel,
          container: true,
          child: SizedBox(
            width: side,
            height: side,
            child: Stack(
              children: [
                Positioned.fill(
                  child: CustomPaint(
                    painter: _BoardPainter(
                      tokens: tk,
                      flipped: _flipped,
                      highlights: {?lastFrom, ?lastTo},
                      selected: selected,
                      dests: selected == null ? const {} : (widget.dests[selected] ?? const {}),
                      occupied: widget.pieces.keys.toSet(),
                      target: widget.target,
                      arrow: widget.arrow,
                      cellOf: _cell,
                    ),
                  ),
                ),
                for (final entry in widget.pieces.entries)
                  () {
                    final (col, row) = _cell(entry.key);
                    Widget piece = PieceView(entry.value, size: cell);
                    if (!still && entry.key == lastTo && lastFrom != null) {
                      final (fromCol, fromRow) = _cell(lastFrom);
                      // A peça desliza da origem até o destino em 300 ms; parada com "reduzir movimento".
                      piece = TweenAnimationBuilder<Offset>(
                        key: ValueKey('slide-$last-${entry.value}'),
                        tween: Tween(begin: Offset((fromCol - col) * cell, (fromRow - row) * cell), end: Offset.zero),
                        duration: const Duration(milliseconds: 300),
                        curve: kEase,
                        builder: (context, offset, child) => Transform.translate(offset: offset, child: child),
                        child: piece,
                      );
                    }
                    return Positioned(
                      key: ValueKey('piece-${entry.key}-${entry.value}'),
                      left: col * cell,
                      top: row * cell,
                      width: cell,
                      height: cell,
                      child: IgnorePointer(child: ExcludeSemantics(child: piece)),
                    );
                  }(),
                for (var row = 0; row < 8; row++)
                  for (var col = 0; col < 8; col++)
                    () {
                      final square = _squareAt(col, row);
                      return Positioned(
                        left: col * cell,
                        top: row * cell,
                        width: cell,
                        height: cell,
                        child: Semantics(
                          label: _squareLabel(square),
                          button: widget.onMove != null && widget.movable != null,
                          selected: square == selected,
                          child: GestureDetector(
                            key: ValueKey('sq-$square'),
                            behavior: HitTestBehavior.opaque,
                            onTap: () => _tap(square),
                          ),
                        ),
                      );
                    }(),
                if (_promoting != null)
                  Positioned.fill(
                    child: _PromotionPicker(color: widget.movable ?? 'w', cell: cell, onPick: _promote),
                  ),
              ],
            ),
          ),
        );
      },
    );
  }
}

/// A escolha da peça da promoção (`.promo`).
class _PromotionPicker extends StatelessWidget {
  const _PromotionPicker({required this.color, required this.cell, required this.onPick});

  final String color;
  final double cell;
  final ValueChanged<String?> onPick;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final em = context.em;
    final side = math.max(kTap, math.min(cell * 1.3, em * 3.6));
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: () => onPick(null),
      child: ColoredBox(
        color: tk.appBg.withValues(alpha: .78),
        child: Center(
          child: Container(
            padding: EdgeInsets.all(em * .9),
            decoration: BoxDecoration(
              color: tk.chip,
              borderRadius: BorderRadius.circular(em * 1.6),
              border: Border.all(color: tk.line),
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(T.promotionTitle, style: ts(context, size: .95, weight: FontWeight.w500)),
                SizedBox(height: em * .6),
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    for (final piece in const ['q', 'r', 'b', 'n'])
                      Padding(
                        padding: EdgeInsets.symmetric(horizontal: em * .2),
                        child: Tappable(
                          key: ValueKey('promo-$piece'),
                          onTap: () => onPick(piece),
                          label: T.promotionNames[piece]!,
                          child: Container(
                            width: side,
                            height: side,
                            alignment: Alignment.center,
                            decoration: BoxDecoration(
                              color: tk.surf2,
                              borderRadius: BorderRadius.circular(em * 1.1),
                              border: Border.all(color: tk.line),
                            ),
                            child: PieceView('$color$piece', size: side * .82),
                          ),
                        ),
                      ),
                  ],
                ),
                SizedBox(height: em * .6),
                PButton(T.cancel, ghost: true, onPressed: () => onPick(null)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// As casas, os destaques, as coordenadas, a marca da dica e a seta: o mesmo desenho do
/// protótipo, numa grade de 80 x 80 unidades.
class _BoardPainter extends CustomPainter {
  _BoardPainter({
    required this.tokens,
    required this.flipped,
    required this.highlights,
    required this.selected,
    required this.dests,
    required this.occupied,
    required this.target,
    required this.arrow,
    required this.cellOf,
  });

  final PawnlyTokens tokens;
  final bool flipped;
  final Set<String> highlights;
  final String? selected;
  final Set<String> dests;
  final Set<String> occupied;
  final String? target;
  final String? arrow;
  final (int, int) Function(String square) cellOf;

  Offset _center(String square, double unit) {
    final (col, row) = cellOf(square);
    return Offset((col * 10 + 5) * unit, (row * 10 + 5) * unit);
  }

  @override
  void paint(Canvas canvas, Size size) {
    final unit = size.width / 80;
    final light = Paint()..color = tokens.sqL;
    final dark = Paint()..color = tokens.sqD;
    for (var col = 0; col < 8; col++) {
      for (var row = 0; row < 8; row++) {
        final file = flipped ? 7 - col : col;
        final rank = flipped ? row : 7 - row;
        canvas.drawRect(
          Rect.fromLTWH(col * 10 * unit, row * 10 * unit, 10 * unit, 10 * unit),
          (file + rank).isOdd ? light : dark,
        );
      }
    }
    // .hl: as casas do último lance, em Volt.
    final highlight = Paint()..color = tokens.cy.withValues(alpha: .35);
    for (final square in highlights) {
      final (col, row) = cellOf(square);
      canvas.drawRect(Rect.fromLTWH(col * 10 * unit, row * 10 * unit, 10 * unit, 10 * unit), highlight);
    }
    // .co: coordenadas no canto das casas.
    final coord = TextStyle(
      fontFamily: kFontFamily,
      fontWeight: FontWeight.w500,
      fontSize: 1.7 * unit,
      color: tokens.coL,
      height: 1,
    );
    for (var i = 0; i < 8; i++) {
      // A coordenada muda de cor com a casa, para ser lida nas claras e nas escuras.
      final onDark = coord.copyWith(color: tokens.coD);
      _text(canvas, _files[flipped ? 7 - i : i], Offset((i * 10 + 8.7) * unit, 78.5 * unit), i.isEven ? onDark : coord);
      _text(canvas, '${flipped ? i + 1 : 8 - i}', Offset(1.3 * unit, (i * 10 + 1.7) * unit), i.isOdd ? onDark : coord);
    }
    // .sel: a casa escolhida.
    final chosen = selected;
    if (chosen != null) {
      final center = _center(chosen, unit);
      canvas.drawRRect(
        RRect.fromRectAndRadius(
          Rect.fromCenter(center: center, width: 8.8 * unit, height: 8.8 * unit),
          Radius.circular(1.5 * unit),
        ),
        Paint()
          ..color = tokens.cy
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.2 * unit,
      );
      canvas.drawRRect(
        RRect.fromRectAndRadius(
          Rect.fromCenter(center: center, width: 7.4 * unit, height: 7.4 * unit),
          Radius.circular(unit),
        ),
        Paint()
          ..color = const Color.fromRGBO(14, 14, 16, .4)
          ..style = PaintingStyle.stroke
          ..strokeWidth = .3 * unit,
      );
    }
    // .dst e .dstc: destinos possíveis (ponto na casa vazia, anel na captura).
    for (final square in dests) {
      final center = _center(square, unit);
      if (occupied.contains(square)) {
        canvas.drawCircle(
          center,
          4.3 * unit,
          Paint()
            ..color = tokens.pcStroke.withValues(alpha: .3)
            ..style = PaintingStyle.stroke
            ..strokeWidth = .8 * unit,
        );
      } else {
        canvas.drawCircle(center, 1.5 * unit, Paint()..color = tokens.pcStroke.withValues(alpha: .28));
      }
    }
    // .tgt: a casa que a dica aponta.
    final hint = target;
    if (hint != null) {
      final center = _center(hint, unit);
      canvas.drawCircle(center, 2.2 * unit, Paint()..color = tokens.cy.withValues(alpha: .95));
      canvas.drawCircle(
        center,
        2.2 * unit,
        Paint()
          ..color = const Color.fromRGBO(14, 14, 16, .35)
          ..style = PaintingStyle.stroke
          ..strokeWidth = .3 * unit,
      );
    }
    // .arw: a seta da dica da partida.
    final move = arrow;
    if (move != null && move.length >= 4) {
      final a = _center(move.substring(0, 2), unit);
      final b = _center(move.substring(2, 4), unit);
      final length = (b - a).distance;
      if (length > 0) {
        final u = (b - a) / length;
        final n = Offset(-u.dy, u.dx);
        final stroke = Paint()
          ..color = tokens.cy.withValues(alpha: .95)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.7 * unit
          ..strokeCap = StrokeCap.round
          ..strokeJoin = StrokeJoin.round;
        final outline = Paint()
          ..color = const Color.fromRGBO(14, 14, 16, .6)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2.3 * unit
          ..strokeCap = StrokeCap.round
          ..strokeJoin = StrokeJoin.round;
        final head = Path()
          ..moveTo((b - u * (5 * unit) - n * (2.4 * unit)).dx, (b - u * (5 * unit) - n * (2.4 * unit)).dy)
          ..lineTo(b.dx, b.dy)
          ..lineTo((b - u * (5 * unit) + n * (2.4 * unit)).dx, (b - u * (5 * unit) + n * (2.4 * unit)).dy);
        final shaft = Path()
          ..moveTo(a.dx, a.dy)
          ..lineTo((b - u * (3.4 * unit)).dx, (b - u * (3.4 * unit)).dy);
        for (final paint in [outline, stroke]) {
          canvas.drawPath(shaft, paint);
          canvas.drawPath(head, paint);
        }
      }
    }
  }

  void _text(Canvas canvas, String text, Offset center, TextStyle style) {
    final painter = TextPainter(text: TextSpan(text: text, style: style), textDirection: TextDirection.ltr)..layout();
    painter.paint(canvas, center - Offset(painter.width / 2, painter.height / 2));
  }

  @override
  bool shouldRepaint(_BoardPainter oldDelegate) => true;
}

/// O tabuleiro com a moldura da tela: de borda a borda no celular, com a sombra fina em volta.
class BoardFrame extends StatelessWidget {
  const BoardFrame({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    return LayoutBuilder(
      builder: (context, box) {
        // Em tela larga (tablet), o tabuleiro para de crescer e ganha os cantos arredondados.
        final limit = math.min(box.maxWidth, context.em * 37);
        final bleed = limit >= box.maxWidth;
        final radius = BorderRadius.circular(bleed ? 0 : PawnlyRadii.board);
        return Center(
          child: Container(
            width: limit,
            foregroundDecoration: BoxDecoration(borderRadius: radius, border: Border.all(color: tk.brd2)),
            child: ClipRRect(borderRadius: radius, child: child),
          ),
        );
      },
    );
  }
}
