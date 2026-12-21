/// O que a aula desenha por cima do tabuleiro: casas acesas, seta, a demonstração do lance e o Pip.
library;

import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../board/board.dart';
import '../theme/tokens.dart';
import '../ui/theme.dart';
import 'controlador.dart';

/// Para onde o Pip anda para mostrar uma casa (CLB-05): uma vizinha livre; sem vaga, fica onde está.
String? pertoDe(String? alvo, Map<String, String> pieces, String orientation, Iterable<String> acesas) {
  if (alvo == null) return null;
  var col = alvo.codeUnitAt(0) - 97;
  var row = 8 - int.parse(alvo.substring(1));
  final flipped = orientation == 'black';
  if (flipped) (col, row) = (7 - col, 7 - row);
  for (final (dc, dr) in const [(-1, 0), (1, 0), (-1, 1), (1, 1), (0, 1), (-2, 0), (2, 0)]) {
    var c = col + dc, r = row + dr;
    if (c < 0 || c > 7 || r < 0 || r > 7) continue;
    if (flipped) (c, r) = (7 - c, 7 - r);
    final casa = '${String.fromCharCode(97 + c)}${8 - r}';
    if (!pieces.containsKey(casa) && !acesas.contains(casa)) return casa;
  }
  return null;
}

class PalcoDaAula extends StatelessWidget {
  const PalcoDaAula({super.key, required this.aula, required this.pieces, required this.orientation});

  final ControladorDaAula aula;
  final Map<String, String> pieces;
  final String orientation;

  /// Canto da casa num tabuleiro de lado [size].
  Offset _canto(String casa, double size) {
    var col = casa.codeUnitAt(0) - 97;
    var row = 8 - int.parse(casa.substring(1));
    if (orientation == 'black') (col, row) = (7 - col, 7 - row);
    return Offset(col * size / 8, row * size / 8);
  }

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final still = MediaQuery.disableAnimationsOf(context);
    return IgnorePointer(
      child: ExcludeSemantics(
        child: LayoutBuilder(
          builder: (context, box) {
            final size = box.maxWidth;
            return ListenableBuilder(
              listenable: aula,
              builder: (context, _) {
                final desenho = aula.desenho;
                final mover = desenho.mover;
                final peca = mover == null ? null : pieces[mover.substring(0, 2)];
                final casa = size / 8;
                final pipLargura = casa * 1.5;
                final onde = _canto(pertoDe(aula.aponta, pieces, orientation, desenho.casas) ?? aula.pip, size);
                final pip = Offset(onde.dx + casa / 2 - pipLargura / 2, onde.dy + casa * .95 - pipLargura * 124 / 120);
                return Stack(
                  clipBehavior: Clip.none,
                  children: [
                    Positioned.fill(
                      child: CustomPaint(
                        painter: _MarcasPainter(desenho, tk, (c) => _canto(c, size) + Offset(casa / 2, casa / 2)),
                      ),
                    ),
                    if (mover != null && peca != null)
                      TweenAnimationBuilder<double>(
                        key: ValueKey('fantasma-$mover'),
                        tween: Tween(begin: still ? 1 : 0, end: 1),
                        duration: const Duration(milliseconds: 1100),
                        curve: Curves.easeInOut,
                        builder: (context, t, child) {
                          final at = Offset.lerp(_canto(mover.substring(0, 2), size), _canto(mover.substring(2, 4), size), t)!;
                          return Positioned(left: at.dx, top: at.dy, child: child!);
                        },
                        child: Opacity(
                          opacity: .55,
                          child: PieceView(
                            desenho.vira == null ? peca : '${peca[0]}${desenho.vira![2].toLowerCase()}',
                            size: casa,
                          ),
                        ),
                      ),
                    AnimatedPositioned(
                      key: const ValueKey('aula-pip'),
                      duration: still ? Duration.zero : const Duration(milliseconds: 700),
                      curve: Curves.easeInOut,
                      left: pip.dx,
                      top: pip.dy,
                      child: SvgPicture.string(
                        _pipSvg(pip, size, tk),
                        width: pipLargura,
                        height: pipLargura * 132 / 120,
                        clipBehavior: Clip.none,
                      ),
                    ),
                  ],
                );
              },
            );
          },
        ),
      ),
    );
  }

  String _pipSvg(Offset pip, double size, PawnlyTokens tk) {
    String hex(Color color) => '#${(color.toARGB32() & 0xFFFFFF).toRadixString(16).padLeft(6, '0')}';
    final ink = hex(tk.pipLine);
    final body = hex(tk.pipFill);
    final gold = hex(tk.pipCol);
    final escala = size / 8 * 1.5 / 120;
    var ombro = 76.0;
    var angulo = aula.humor == 'aceno' ? -50.0 : 0.0;
    final aponta = aula.aponta;
    if (aponta != null) {
      final alvo = _canto(aponta, size) + Offset(size / 16, size / 16);
      if (alvo.dx < pip.dx + 60 * escala) ombro = 44;
      final de = pip + Offset(ombro * escala, 80 * escala);
      angulo = math.atan2(alvo.dy - de.dy, alvo.dx - de.dx) * 180 / math.pi;
    }
    // a boca em quatro aberturas, para o desenho não mudar a cada tique
    final boca = (aula.boca * 3).round() / 3;
    final festa = aula.humor == 'festa';
    final (sobE, sobD) = switch (aula.humor) {
      'nao' => ('rotate(-14 50 21)', 'rotate(14 70 21)'),
      'pensando' => ('', 'translate(0 -4) rotate(-10 70 21)'),
      _ => ('', ''),
    };
    final traco = 'fill="$body" stroke="$ink" stroke-width="3.6" stroke-linejoin="round"';
    final linha = 'fill="none" stroke="$ink" stroke-width="3.6" stroke-linecap="round"';
    final braco = aponta == null && aula.humor != 'aceno'
        ? ''
        : '<g transform="translate($ombro 80) rotate($angulo)"><path $linha d="M0 0Q18-8 34 0"/>'
              '<circle $traco cx="39" cy="0" r="8"/><path $linha d="M45-2h11"/></g>';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 132">'
        '<ellipse fill="#0c0a09" fill-opacity=".14" cx="60" cy="126" rx="42" ry="5"/>'
        '<path $traco d="M46 60h28c0 18 8 32 18 48H28c10-16 18-30 18-48z"/>'
        '<rect $traco x="21" y="106" width="78" height="18" rx="9"/><circle $traco cx="60" cy="35" r="24"/>'
        '<path $linha transform="$sobE" d="M45 22q5-4 11-1"/><path $linha transform="$sobD" d="M64 21q6-3 11 1"/>'
        '<circle fill="$ink" cx="51" cy="31" r="3.8"/><circle fill="$ink" cx="69" cy="31" r="3.8"/>'
        '<ellipse fill="$ink" cx="60" cy="45" rx="${festa ? 7.8 : 6.5 - boca * 1.6}" ry="${festa ? 7 : 1.4 + boca * 6}"/>'
        '<rect fill="$gold" stroke="$ink" stroke-width="3.6" x="33" y="57" width="54" height="11" rx="5.5"/>'
        '${festa ? '<path fill="$gold" stroke="$ink" stroke-width="3.6" stroke-linejoin="round" d="M43 15L46 0l7 8 7-10 7 10 7-8 3 15z"/>' : ''}'
        '$braco</svg>';
  }
}

class _MarcasPainter extends CustomPainter {
  _MarcasPainter(this.desenho, this.tokens, this.meio);

  final Desenho desenho;
  final PawnlyTokens tokens;
  final Offset Function(String casa) meio;

  @override
  void paint(Canvas canvas, Size size) {
    final casa = size.width / 8;
    for (final nome in desenho.casas) {
      final proibida = nome == desenho.proibido;
      canvas.drawRect(
        Rect.fromCenter(center: meio(nome), width: casa, height: casa),
        Paint()..color = (proibida ? const Color(0xFFB23A2E) : tokens.latao).withValues(alpha: proibida ? .4 : .55),
      );
    }
    final traco = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = casa * .15
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    final seta = desenho.seta;
    if (seta != null) {
      final a = meio(seta.substring(0, 2));
      final b = meio(seta.substring(2, 4));
      final u = (b - a) / (b - a).distance;
      final n = Offset(-u.dy, u.dx);
      final t = b - u * casa * .25;
      final base = t - u * casa * .3;
      canvas.drawPath(
        Path()
          ..moveTo(a.dx, a.dy)
          ..lineTo(t.dx, t.dy)
          ..moveTo(base.dx + n.dx * casa * .24, base.dy + n.dy * casa * .24)
          ..lineTo(t.dx, t.dy)
          ..lineTo(base.dx - n.dx * casa * .24, base.dy - n.dy * casa * .24),
        traco..color = tokens.cye,
      );
    }
    final proibido = desenho.proibido;
    if (proibido != null) {
      final c = meio(proibido);
      final r = casa * .3;
      traco.color = const Color(0xFF0C0A09);
      canvas.drawLine(c + Offset(-r, -r), c + Offset(r, r), traco);
      canvas.drawLine(c + Offset(r, -r), c + Offset(-r, r), traco);
    }
    final nome = desenho.nome;
    if (nome != null) {
      final c = meio(nome);
      final y = c.dy < casa ? c.dy + casa * .7 : c.dy - casa * .7;
      canvas.drawRRect(
        RRect.fromRectAndRadius(Rect.fromCenter(center: Offset(c.dx, y), width: casa * .8, height: casa * .5), const Radius.circular(4)),
        Paint()..color = const Color(0xFF241A2B),
      );
      final texto = TextPainter(
        text: TextSpan(
          text: nome,
          style: TextStyle(fontFamily: kFontFamily, fontSize: casa * .3, color: const Color(0xFFFFFFFF)),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      texto.paint(canvas, Offset(c.dx - texto.width / 2, y - texto.height / 2));
      texto.dispose();
    }
  }

  @override
  bool shouldRepaint(_MarcasPainter old) => old.desenho != desenho || old.tokens != tokens;
}
