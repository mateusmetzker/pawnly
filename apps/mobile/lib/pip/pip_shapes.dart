/// Pip, o mascote do Pawnly (MIT): as formas das seis expressões, as mesmas do sprite da web
/// (`apps/web/src/ui/Pip/pip.svg`, viewBox 120x132). Um teste de paridade lê o sprite e falha
/// se alguma forma daqui divergir.
///
/// Classes: `pb` corpo (Ink), `pf` rosto (cor do fundo), `pv` detalhe Volt, sempre preenchimento;
/// `pvs`, `pfs` e `pzs` são os traços; `pip-sh` é a sombra no chão.
library;

enum PipMood { feliz, pensando, errou, vitoria, sono, piscando }

/// Onde a forma fica no desenho: a sombra não se mexe, o corpo respira e os olhos piscam.
enum PipLayer { shadow, body, eyes }

class PipShape {
  const PipShape(this.layer, this.tag, this.cls, this.attrs);

  final PipLayer layer;

  /// O elemento SVG: `path`, `rect`, `circle` ou `ellipse`.
  final String tag;

  /// As classes do sprite, separadas por espaço.
  final String cls;
  final Map<String, String> attrs;
}

const double kPipWidth = 120;
const double kPipHeight = 132;

/// Sombra no chão, fora do grupo que respira.
const PipShape kPipShadow = PipShape(PipLayer.shadow, 'ellipse', 'pip-sh', {'cx': '80', 'cy': '128.5', 'rx': '38', 'ry': '3'});

/// Silhueta do peão e o colarinho Volt: iguais nas seis expressões.
const List<PipShape> kPipBody = [
  PipShape(PipLayer.body, 'path', 'pb', {'d': 'M46 60h28c0 18 8 32 18 48H28c10-16 18-30 18-48z'}),
  PipShape(PipLayer.body, 'rect', 'pb', {'x': '21', 'y': '106', 'width': '78', 'height': '18', 'rx': '9'}),
  PipShape(PipLayer.body, 'circle', 'pb', {'cx': '60', 'cy': '35', 'r': '22'}),
  PipShape(PipLayer.body, 'rect', 'pv pvs', {'x': '33', 'y': '56', 'width': '54', 'height': '11', 'rx': '5.5'}),
];

/// O rosto e os enfeites de cada expressão.
const Map<PipMood, List<PipShape>> kPipFaces = {
  PipMood.feliz: [
    PipShape(PipLayer.eyes, 'circle', 'pf', {'cx': '51', 'cy': '33', 'r': '3.6'}),
    PipShape(PipLayer.eyes, 'circle', 'pf', {'cx': '69', 'cy': '33', 'r': '3.6'}),
    PipShape(PipLayer.body, 'path', 'pfs', {'d': 'M51 42q9 8 18 0'}),
    PipShape(PipLayer.body, 'circle', 'pv', {'cx': '42', 'cy': '41', 'r': '3'}),
    PipShape(PipLayer.body, 'circle', 'pv', {'cx': '78', 'cy': '41', 'r': '3'}),
  ],
  PipMood.pensando: [
    PipShape(PipLayer.eyes, 'circle', 'pf', {'cx': '51', 'cy': '33', 'r': '4.6'}),
    PipShape(PipLayer.eyes, 'circle', 'pf', {'cx': '69', 'cy': '33', 'r': '4.6'}),
    PipShape(PipLayer.eyes, 'circle', 'pb', {'cx': '53', 'cy': '31.2', 'r': '2'}),
    PipShape(PipLayer.eyes, 'circle', 'pb', {'cx': '71', 'cy': '31.2', 'r': '2'}),
    PipShape(PipLayer.body, 'path', 'pfs', {'d': 'M64 23q6-4 12-1'}),
    PipShape(PipLayer.body, 'path', 'pfs', {'d': 'M55 44h10'}),
    PipShape(PipLayer.body, 'circle', 'pv pvs', {'cx': '88', 'cy': '24', 'r': '2.3', 'stroke-width': '1.6'}),
    PipShape(PipLayer.body, 'circle', 'pv pvs', {'cx': '96', 'cy': '16', 'r': '3.2', 'stroke-width': '1.6'}),
    PipShape(PipLayer.body, 'circle', 'pv pvs', {'cx': '106', 'cy': '7', 'r': '4.4', 'stroke-width': '1.6'}),
  ],
  PipMood.errou: [
    PipShape(PipLayer.eyes, 'circle', 'pf', {'cx': '51', 'cy': '34', 'r': '3.6'}),
    PipShape(PipLayer.eyes, 'circle', 'pf', {'cx': '69', 'cy': '34', 'r': '3.6'}),
    PipShape(PipLayer.body, 'path', 'pfs', {'d': 'M44 26l9-3M67 23l9 3'}),
    PipShape(PipLayer.body, 'path', 'pfs', {'d': 'M53 44q7 4 14-1'}),
    PipShape(PipLayer.body, 'rect', 'pv pvs', {'x': '35', 'y': '17', 'width': '15', 'height': '7', 'rx': '3.5', 'transform': 'rotate(-28 42 20)'}),
  ],
  PipMood.vitoria: [
    PipShape(PipLayer.body, 'path', 'pv pvs', {'d': 'M42 16L45 2l8 8 7-10 7 10 8-8 3 14z'}),
    PipShape(PipLayer.body, 'path', 'pfs', {'d': 'M45 37q6-8 12 0M63 37q6-8 12 0'}),
    PipShape(PipLayer.body, 'path', 'pf', {'d': 'M50 44q10 11 20 0z'}),
    PipShape(PipLayer.body, 'circle', 'pv', {'cx': '41', 'cy': '43', 'r': '3'}),
    PipShape(PipLayer.body, 'circle', 'pv', {'cx': '79', 'cy': '43', 'r': '3'}),
    PipShape(PipLayer.body, 'path', 'pv pvs', {'transform': 'translate(17 40)', 'd': 'M0-8l2.5 5.5L8 0l-5.5 2.5L0 8l-2.5-5.5L-8 0l5.5-2.5z'}),
    PipShape(PipLayer.body, 'path', 'pv pvs', {'transform': 'translate(103 28) scale(.75)', 'd': 'M0-8l2.5 5.5L8 0l-5.5 2.5L0 8l-2.5-5.5L-8 0l5.5-2.5z'}),
  ],
  PipMood.sono: [
    PipShape(PipLayer.body, 'path', 'pv pvs', {'d': 'M41 22Q40 2 66 5Q58 12 80 22z'}),
    PipShape(PipLayer.body, 'circle', 'pv pvs', {'cx': '68', 'cy': '4.5', 'r': '3.2'}),
    PipShape(PipLayer.body, 'path', 'pfs', {'d': 'M45 36q6 5 12 0M63 36q6 5 12 0'}),
    PipShape(PipLayer.body, 'circle', 'pf', {'cx': '60', 'cy': '46', 'r': '2.4'}),
    PipShape(PipLayer.body, 'path', 'pzs', {'d': 'M86 30h8l-8 9h8'}),
    PipShape(PipLayer.body, 'path', 'pzs', {'d': 'M97 16h11l-11 12h11'}),
  ],
  PipMood.piscando: [
    PipShape(PipLayer.body, 'circle', 'pf', {'cx': '51', 'cy': '33', 'r': '3.6'}),
    PipShape(PipLayer.body, 'path', 'pfs', {'d': 'M63 34q6-6 12 0'}),
    PipShape(PipLayer.body, 'path', 'pfs', {'d': 'M51 42q9 8 18 0'}),
    PipShape(PipLayer.body, 'circle', 'pv', {'cx': '42', 'cy': '41', 'r': '3'}),
    PipShape(PipLayer.body, 'circle', 'pv', {'cx': '78', 'cy': '41', 'r': '3'}),
  ],
};

/// Todas as formas de uma expressão, na ordem do sprite.
List<PipShape> pipShapesOf(PipMood mood) => [kPipShadow, ...kPipBody, ...kPipFaces[mood]!];
