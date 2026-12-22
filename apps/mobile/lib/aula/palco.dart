/// O que a aula desenha por cima do tabuleiro: casas acesas, seta, a demonstração do lance e o Pip.
library;

import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../board/board.dart';
import '../pip/pip.dart';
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
  const PalcoDaAula({super.key, required this.aula, required this.pieces, required this.orientation, this.fixo, this.pipFixo});

  final ControladorDaAula aula;
  final Map<String, String> pieces;
  final String orientation;

  /// Na aula de abertura o desenho e o lugar do Pip vêm do passo, não das cenas da fala.
  final Desenho? fixo;
  final String? pipFixo;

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
                final desenho = fixo ?? aula.desenho;
                final mover = desenho.mover;
                final peca = mover == null ? null : pieces[mover.substring(0, 2)];
                final casa = size / 8;
                final pipLargura = casa * 1.5;
                final onde = _canto(pertoDe(aula.aponta, pieces, orientation, desenho.casas) ?? pipFixo ?? aula.pip, size);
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
                      child: _pip(pip, size),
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

  /// O Pip da aula, com as mesmas camadas da web: corpo, cabeça com olhos, sobrancelhas e boca, gola,
  /// coroa da festa e o braço que aponta.
  Widget _pip(Offset pip, double size) {
    final largura = size / 8 * 1.5;
    final escala = largura / 120;
    var ombro = 76.0;
    var angulo = aula.humor == 'aceno' ? -50.0 : 0.0;
    final aponta = aula.aponta;
    if (aponta != null) {
      final alvo = _canto(aponta, size) + Offset(size / 16, size / 16);
      if (alvo.dx < pip.dx + 60 * escala) ombro = 44;
      final de = pip + Offset(ombro * escala, 80 * escala);
      angulo = math.atan2(alvo.dy - de.dy, alvo.dx - de.dx) * 180 / math.pi;
    }
    return SizedBox(
      width: largura,
      height: largura * 132 / 120,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          PipLayer('sombra', width: largura),
          PipLayer('aula-corpo', width: largura),
          PipLayer('aula-cabeca', width: largura),
          // a boca em quatro aberturas, para o desenho não mudar a cada tique
          Positioned.fill(child: CustomPaint(painter: _RostoPainter((aula.boca * 3).round() / 3, aula.humor))),
          PipLayer('aula-olhos', width: largura),
          PipLayer('aula-gola', width: largura),
          if (aula.humor == 'festa') PipLayer('aula-coroa', width: largura),
          if (aponta != null || aula.humor == 'aceno')
            Positioned(
              left: (ombro - 8) * escala,
              top: (80 - 16) * escala,
              width: 64 * escala,
              height: 32 * escala,
              child: Transform.rotate(
                angle: angulo * math.pi / 180,
                alignment: Alignment.topLeft,
                origin: Offset(8 * escala, 16 * escala),
                child: Image.asset('assets/pip/aula-braco.webp', fit: BoxFit.fill, gaplessPlayback: true),
              ),
            ),
        ],
      ),
    );
  }
}

/// As sobrancelhas e a boca, no quadro de 120 x 132 do Pip.
class _RostoPainter extends CustomPainter {
  const _RostoPainter(this.boca, this.humor);

  final double boca;
  final String? humor;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 120);
    const tinta = Color(0xFF241A2B);
    final linha = Paint()
      ..color = tinta
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.6
      ..strokeCap = StrokeCap.round;
    void sobrancelha(Path path, Offset centro, double graus, double dy) {
      canvas
        ..save()
        ..translate(centro.dx, centro.dy + dy)
        ..rotate(graus * math.pi / 180)
        ..translate(-centro.dx, -centro.dy)
        ..drawPath(path, linha)
        ..restore();
    }

    final esquerda = Path()
      ..moveTo(45, 22)
      ..quadraticBezierTo(49, 19, 54, 21);
    final direita = Path()
      ..moveTo(66, 21)
      ..quadraticBezierTo(71, 19, 75, 22);
    sobrancelha(esquerda, const Offset(49.5, 21), humor == 'nao' ? -14 : 0, 0);
    sobrancelha(
      direita,
      const Offset(70.5, 21),
      humor == 'nao' ? 14 : (humor == 'pensando' ? -10 : 0),
      humor == 'pensando' ? -4 : 0,
    );
    final festa = humor == 'festa';
    canvas.drawOval(
      Rect.fromCenter(
        center: const Offset(60, 40.8),
        width: festa ? 11 : 9.2 * (1 - boca * .2),
        height: festa ? 10 : 2.4 * (1 + boca * 3.5),
      ),
      Paint()..color = tinta,
    );
  }

  @override
  bool shouldRepaint(_RostoPainter old) => old.boca != boca || old.humor != humor;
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
