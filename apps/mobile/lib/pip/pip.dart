import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../theme/tokens.dart';
import '../ui/kit.dart';
import '../ui/theme.dart';
import 'characters.dart';
import 'pip_shapes.dart';

export 'pip_shapes.dart' show PipMood;

String _paint(String attribute, Color color) {
  final hex = (color.toARGB32() & 0xFFFFFF).toRadixString(16).padLeft(6, '0');
  final opacity = color.a >= 1 ? '' : ' $attribute-opacity="${color.a.toStringAsFixed(3)}"';
  return '$attribute="#$hex"$opacity';
}

/// O SVG de uma camada do Pip. As classes do sprite viram atributos, com as cores do tema:
/// adesivo de traço, com o corpo de ameixa, contorno em ébano e detalhes de latão.
String pipSvg(
  Iterable<PipShape> shapes, {
  required Color body,
  required Color face,
  required Color shadow,
  required Color detail,
}) {
  final buffer = StringBuffer(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${kPipWidth.toInt()} ${kPipHeight.toInt()}">',
  );
  for (final shape in shapes) {
    final classes = shape.cls.split(' ');
    final style = <String>[];
    if (classes.contains('pb')) {
      style.add(_paint('fill', body));
      // O brilho do olho (`.pip-e .pb`) não leva contorno.
      if (shape.layer != PipLayer.eyes) style.add('${_paint('stroke', face)} stroke-width="3.6" stroke-linejoin="round"');
    }
    if (classes.contains('pf')) style.add(_paint('fill', face));
    if (classes.contains('pv')) style.add(_paint('fill', detail));
    if (classes.contains('pip-sh')) style.add(_paint('fill', shadow));
    if (classes.contains('pvs')) {
      style.add('${_paint('stroke', face)} stroke-linejoin="round"');
      if (!shape.attrs.containsKey('stroke-width')) style.add('stroke-width="3.6"');
    }
    if (classes.contains('pfs')) {
      style.add('fill="none" ${_paint('stroke', face)} stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"');
    }
    if (classes.contains('pzs')) {
      style.add('fill="none" ${_paint('stroke', face)} stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"');
    }
    final attrs = [for (final entry in shape.attrs.entries) '${entry.key}="${entry.value}"'].join(' ');
    buffer.write('<${shape.tag} $attrs ${style.join(' ')}/>');
  }
  buffer.write('</svg>');
  return buffer.toString();
}

/// O centro dos olhos, no sistema de coordenadas do sprite: é em volta dele que o Pip pisca.
Offset pipEyesCenter(PipMood mood) {
  var left = double.infinity, top = double.infinity, right = -double.infinity, bottom = -double.infinity;
  for (final shape in kPipFaces[mood]!) {
    if (shape.layer != PipLayer.eyes || shape.tag != 'circle') continue;
    final cx = double.parse(shape.attrs['cx']!), cy = double.parse(shape.attrs['cy']!), r = double.parse(shape.attrs['r']!);
    left = math.min(left, cx - r);
    right = math.max(right, cx + r);
    top = math.min(top, cy - r);
    bottom = math.max(bottom, cy + r);
  }
  return left.isFinite ? Offset((left + right) / 2, (top + bottom) / 2) : const Offset(60, 33);
}

/// A fase do Pip (CLB-07), de 0 (peão) a 5 (dama). A raiz do app alimenta com as lições concluídas.
class PipStage extends InheritedWidget {
  const PipStage({super.key, required this.stage, required super.child});

  final int stage;

  static int of(BuildContext context) => context.dependOnInheritedWidgetOfExactType<PipStage>()?.stage ?? 0;

  @override
  bool updateShouldNotify(PipStage oldWidget) => oldWidget.stage != stage;
}

enum PipSize {
  /// Acompanha o texto: 3.3em.
  md(3.3),

  /// Estados vazios: 6.2em.
  xl(6.2),

  /// Tela inteira: 9em.
  xxl(9);

  const PipSize(this.em);
  final double em;
}

/// Quanto o Pip respira e pisca no instante [elapsed], como as animações do sprite da web:
/// `pip-breathe` (4,6 s, ease-in-out) e `pip-blink` (5,2 s, fecha os olhos entre 92% e 100%).
({double breath, double eyes}) pipMotionAt(Duration elapsed) {
  final breathT = (elapsed.inMicroseconds % 4600000) / 4600000;
  final half = breathT < .5 ? breathT * 2 : (1 - breathT) * 2;
  final breath = Curves.easeInOut.transform(half);
  final blinkT = (elapsed.inMicroseconds % 5200000) / 5200000;
  double eyes = 1;
  if (blinkT > .92 && blinkT <= .95) {
    eyes = 1 - .92 * Curves.ease.transform((blinkT - .92) / .03);
  } else if (blinkT > .95) {
    eyes = .08 + .92 * Curves.ease.transform((blinkT - .95) / .05);
  }
  return (breath: breath, eyes: eyes);
}

/// O desenho do Pip numa das seis expressões. É sempre decorativo: fica fora da árvore de
/// acessibilidade, e a frase dele vai em texto, ao lado (MAS-10).
///
/// Sem "reduzir movimento", respira devagar e pisca de vez em quando; com ele, fica parado (MAS-11).
class Pip extends StatefulWidget {
  const Pip({super.key, this.mood = PipMood.feliz, this.size = PipSize.md});

  final PipMood mood;
  final PipSize size;

  @override
  State<Pip> createState() => _PipState();
}

class _PipState extends State<Pip> with SingleTickerProviderStateMixin {
  // 119,6 s é o menor tempo em que as duas animações (4,6 s e 5,2 s) fecham juntas.
  static const _cycle = Duration(milliseconds: 119600);
  late final AnimationController _controller = AnimationController(vsync: this, duration: _cycle);

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final still = MediaQuery.disableAnimationsOf(context);
    if (still && _controller.isAnimating) {
      _controller
        ..stop()
        ..value = 0;
    } else if (!still && !_controller.isAnimating) {
      _controller.repeat();
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final body = tk.pipFill;
    final face = tk.pipLine;
    final stage = PipStage.of(context);
    Widget? worn(String svg) => svg.isEmpty
        ? null
        : SvgPicture.string(stageSvg(svg, tk), width: context.em * widget.size.em, clipBehavior: Clip.none);
    // A coroa da vitória e a touca do sono já ocupam a cabeça.
    final busy = stage > 2 && (widget.mood == PipMood.vitoria || widget.mood == PipMood.sono);
    final behind = worn(kStageBehind[stage]);
    final front = busy ? null : worn(kStageFront[stage]);
    const shadow = Color(0x00000000);
    final width = context.em * widget.size.em;
    final height = width * kPipHeight / kPipWidth;
    final scale = width / kPipWidth;
    final shapes = pipShapesOf(widget.mood);
    Widget layer(PipLayer which) => SvgPicture.string(
      pipSvg(shapes.where((shape) => shape.layer == which), body: body, face: face, shadow: shadow, detail: tk.pipCol),
      width: width,
      height: height,
    );
    final hasEyes = shapes.any((shape) => shape.layer == PipLayer.eyes);
    final eyesCenter = pipEyesCenter(widget.mood) * scale;
    return ExcludeSemantics(
      child: SizedBox(
        width: width,
        height: height,
        child: Stack(
          children: [
            layer(PipLayer.shadow),
            AnimatedBuilder(
              animation: _controller,
              builder: (context, _) {
                final motion = _controller.isAnimating ? pipMotionAt(_cycle * _controller.value) : (breath: 0.0, eyes: 1.0);
                return Transform(
                  key: const ValueKey('pip-breath'),
                  // translateY(-1.2px) scale(1.012, 1.022), em volta da base do peão.
                  transform: Matrix4.identity()
                    ..translateByDouble(0, -1.2 * scale * motion.breath, 0, 1)
                    ..scaleByDouble(1 + .012 * motion.breath, 1 + .022 * motion.breath, 1, 1),
                  origin: Offset(60 * scale, 124 * scale),
                  child: Stack(
                    clipBehavior: Clip.none,
                    children: [
                      ?behind,
                      layer(PipLayer.body),
                      if (hasEyes)
                        Transform(
                          key: const ValueKey('pip-eyes'),
                          transform: Matrix4.identity()..scaleByDouble(1, motion.eyes, 1, 1),
                          origin: eyesCenter,
                          child: layer(PipLayer.eyes),
                        ),
                      ?front,
                    ],
                  ),
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}

enum SayTone {
  /// Balão claro.
  plain,

  /// Balão azul claro, para o acerto.
  ok,
}

/// O balão com a frase do Pip (`.say`). A frase é texto da tela, anunciada como mensagem de
/// status (MAS-10).
class PipBalloon extends StatelessWidget {
  const PipBalloon(this.text, {super.key, this.tone = SayTone.plain, this.tailUp = false, this.center = false});

  final String text;
  final SayTone tone;

  /// A ponta do balão para cima (estado vazio), em vez de para a esquerda.
  final bool tailUp;
  final bool center;

  @override
  Widget build(BuildContext context) {
    final tk = context.tk;
    final em = context.em * .92;
    final ok = tone == SayTone.ok;
    final background = ok ? tk.wash : (context.onNight ? tk.tint : tk.surf);
    final border = ok || context.onNight ? null : tk.line;
    final foreground = tk.ink;
    return CustomPaint(
      painter: _BalloonPainter(
        fill: background,
        stroke: border,
        radius: PawnlyRadii.balloon,
        tail: em * .42,
        tailUp: tailUp,
        shadow: null,
      ),
      child: Padding(
        padding: EdgeInsets.symmetric(horizontal: em * .9, vertical: em * .6),
        child: Semantics(
          liveRegion: true,
          child: Text(
            text,
            textAlign: center ? TextAlign.center : TextAlign.start,
            style: ts(context, size: .92, color: foreground, height: 1.35),
          ),
        ),
      ),
    );
  }
}

class _BalloonPainter extends CustomPainter {
  _BalloonPainter({
    required this.fill,
    required this.stroke,
    required this.radius,
    required this.tail,
    required this.tailUp,
    required this.shadow,
  });

  final Color fill;
  final Color? stroke;
  final double radius;
  final double tail;
  final bool tailUp;
  final Color? shadow;

  @override
  void paint(Canvas canvas, Size size) {
    final r = math.min(radius, size.shortestSide / 2);
    final body = Path()..addRRect(RRect.fromRectAndRadius(Offset.zero & size, Radius.circular(r)));
    final point = Path();
    if (tailUp) {
      final x = size.width / 2;
      point
        ..moveTo(x - tail, .5)
        ..lineTo(x, -tail)
        ..lineTo(x + tail, .5)
        ..close();
    } else {
      final y = size.height / 2;
      point
        ..moveTo(.5, y - tail)
        ..lineTo(-tail, y)
        ..lineTo(.5, y + tail)
        ..close();
    }
    final shape = Path.combine(PathOperation.union, body, point);
    if (shadow != null) {
      canvas.drawPath(
        shape.shift(Offset(0, size.height * .12 + 4)),
        Paint()
          ..color = shadow!
          ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 12),
      );
    }
    canvas.drawPath(shape, Paint()..color = fill);
    if (stroke != null) {
      canvas.drawPath(
        shape,
        Paint()
          ..color = stroke!
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1,
      );
    }
  }

  @override
  bool shouldRepaint(_BalloonPainter oldDelegate) =>
      oldDelegate.fill != fill ||
      oldDelegate.stroke != stroke ||
      oldDelegate.radius != radius ||
      oldDelegate.tailUp != tailUp ||
      oldDelegate.shadow != shadow;
}

/// O Pip e a frase dele num balão (`.pipb`).
class PipSay extends StatelessWidget {
  const PipSay(this.text, {super.key, this.mood = PipMood.feliz, this.tone = SayTone.plain});

  final String text;
  final PipMood mood;
  final SayTone tone;

  @override
  Widget build(BuildContext context) => Row(
    children: [
      Pip(mood: mood),
      SizedBox(width: context.em * .75),
      Expanded(child: PipBalloon(text, tone: tone)),
    ],
  );
}

/// Estado vazio (`.empty`): o Pip, uma frase que diz o porquê e um botão (MAS-08).
class PipEmpty extends StatelessWidget {
  const PipEmpty({super.key, required this.text, this.mood = PipMood.piscando, this.action, this.tone = SayTone.plain});

  final String text;
  final PipMood mood;
  final SayTone tone;

  /// A única ação da tela vazia.
  final PButton? action;

  @override
  Widget build(BuildContext context) {
    final em = context.em;
    return Padding(
      padding: EdgeInsets.symmetric(vertical: em * .4),
      child: Column(
        children: [
          Pip(mood: mood, size: PipSize.xl),
          SizedBox(height: em),
          ConstrainedBox(
            constraints: BoxConstraints(maxWidth: em * 19),
            child: PipBalloon(text, tone: tone, tailUp: true, center: true),
          ),
          if (action != null) ...[SizedBox(height: em), SizedBox(width: double.infinity, child: action)],
        ],
      ),
    );
  }
}
