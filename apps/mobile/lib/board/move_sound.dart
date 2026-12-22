/// Qual som um lance faz, lido só do que o tabuleiro desenha: as peças antes, depois e o lance.
library;

import '../ui/sound.dart';

const _orthogonal = [(1, 0), (-1, 0), (0, 1), (0, -1)];
const _diagonal = [(1, 1), (1, -1), (-1, 1), (-1, -1)];
const _knight = [(1, 2), (2, 1), (2, -1), (1, -2), (-1, -2), (-2, -1), (-2, 1), (-1, 2)];

int _file(String square) => square.codeUnitAt(0) - 97;
int _rank(String square) => int.parse(square[1]) - 1;
bool _inside(int file, int rank) => file >= 0 && file < 8 && rank >= 0 && rank < 8;
String _square(int file, int rank) => '${String.fromCharCode(97 + file)}${rank + 1}';

/// A casa [at] está atacada pelas peças da cor [by] (`w` ou `b`).
bool _attacked(Map<String, String> pieces, String at, String by) {
  bool piece(int df, int dr, String types) {
    final file = _file(at) + df;
    final rank = _rank(at) + dr;
    if (!_inside(file, rank)) return false;
    final found = pieces[_square(file, rank)];
    return found != null && found[0] == by && types.contains(found[1]);
  }

  bool slides(List<(int, int)> directions, String types) => directions.any((direction) {
    final (df, dr) = direction;
    for (var step = 1; step < 8; step++) {
      final file = _file(at) + df * step;
      final rank = _rank(at) + dr * step;
      if (!_inside(file, rank)) return false;
      if (pieces.containsKey(_square(file, rank))) return piece(df * step, dr * step, types);
    }
    return false;
  });

  final pawnRank = by == 'w' ? -1 : 1;
  return piece(1, pawnRank, 'p') ||
      piece(-1, pawnRank, 'p') ||
      _knight.any((d) => piece(d.$1, d.$2, 'n')) ||
      [..._orthogonal, ..._diagonal].any((d) => piece(d.$1, d.$2, 'k')) ||
      slides(_orthogonal, 'rq') ||
      slides(_diagonal, 'bq');
}

/// O som do lance [uci], na prioridade xeque, promoção, roque, captura e lance. Numa posição que
/// não veio desse lance (voltar, pular passo) a casa de origem está vazia e vale o lance comum.
GameSound moveSound(Map<String, String> before, Map<String, String> after, String uci) {
  final from = uci.substring(0, 2);
  final to = uci.substring(2, 4);
  final mover = before[from];
  final arrived = after[to];
  if (mover == null || arrived == null || mover[0] != arrived[0]) return GameSound.lance;
  final color = mover[0];
  final enemyKing = color == 'w' ? 'bk' : 'wk';
  for (final MapEntry(key: square, value: piece) in after.entries) {
    if (piece == enemyKing && _attacked(after, square, color)) return GameSound.xeque;
  }
  if (mover[1] == 'p' && arrived[1] != 'p') return GameSound.promocao;
  if (mover[1] == 'k' && (_file(from) - _file(to)).abs() == 2) return GameSound.roque;
  return after.length < before.length ? GameSound.captura : GameSound.lance;
}
