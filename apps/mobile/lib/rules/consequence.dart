/// O que acontece se o lance errado for jogado: a melhor resposta imediata do adversário, pelas
/// regras. A mesma regra de `packages/core/src/lessons/consequence.ts`.
library;

import 'position.dart';

enum CostKind { mate, captured, loses }

class Cost {
  const Cost(this.kind, this.after, this.reply, this.playedUci);
  final CostKind kind;

  /// A posição depois do lance errado.
  final Position after;
  final Played reply;
  final String playedUci;
}

const _value = {'p': 1, 'n': 3, 'b': 3, 'r': 5, 'q': 9, 'k': 100};

/// `null` quando o lance não vale ou quando a resposta não ganha nada.
Cost? costOf(Position position, String uci) {
  final first = position.play(uci);
  if (first == null) return null;
  final after = first.position;
  final replies = [for (final reply in after.legalMoves()) after.play(reply)!];
  int gain(Played p) => _value[p.move.captured] ?? 0;
  Played? cheapest(Iterable<Played> list) {
    final sorted = list.toList()
      ..sort((a, b) {
        if (gain(a) != gain(b)) return gain(b) - gain(a);
        final piece = _value[a.move.piece]! - _value[b.move.piece]!;
        return piece != 0 ? piece : a.move.uci.compareTo(b.move.uci);
      });
    return sorted.isEmpty ? null : sorted.first;
  }

  final mate = replies.where((p) => p.move.mate).firstOrNull;
  final onMoved = cheapest(replies.where((p) => p.move.captured != null && p.move.to == first.move.to));
  // Uma captura em outra casa só conta quando vale mais que a peça que a faz.
  final elsewhere = cheapest(replies.where((p) => gain(p) > _value[p.move.piece]! && p.move.to != first.move.to));
  final reply = mate ?? onMoved ?? elsewhere;
  if (reply == null) return null;
  final kind = mate != null ? CostKind.mate : (identical(reply, onMoved) ? CostKind.captured : CostKind.loses);
  return Cost(kind, after, reply, first.move.uci);
}
