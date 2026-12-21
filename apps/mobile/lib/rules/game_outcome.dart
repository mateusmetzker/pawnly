/// Regra 4 das cinco que o app reimplementa: o fim da partida e o motivo.
library;

import 'position.dart';

/// Os motivos de fim, com o nome que vai no evento `game.finished`.
enum EndReason {
  checkmate('checkmate'),
  stalemate('stalemate'),
  threefold('threefold'),
  fiftyMoves('fifty_moves'),
  insufficientMaterial('insufficient_material'),
  resignation('resignation');

  const EndReason(this.wire);
  final String wire;
}

class Outcome {
  const Outcome.ongoing() : over = false, winner = null, reason = null;
  const Outcome.ended(this.reason, {this.winner}) : over = true;

  final bool over;

  /// `white`, `black` ou `null` no empate.
  final String? winner;
  final EndReason? reason;
}

/// Diz se a posição encerra a partida e por quê (PLY-04): xeque-mate, afogamento, tripla
/// repetição, regra dos 50 lances ou material insuficiente.
Outcome outcomeOf(Position position) {
  if (position.isCheckmate) {
    return Outcome.ended(EndReason.checkmate, winner: position.whiteToMove ? 'black' : 'white');
  }
  if (position.isStalemate) return const Outcome.ended(EndReason.stalemate);
  if (position.isThreefold) return const Outcome.ended(EndReason.threefold);
  if (position.isFiftyMoves) return const Outcome.ended(EndReason.fiftyMoves);
  if (position.isInsufficientMaterial) return const Outcome.ended(EndReason.insufficientMaterial);
  return const Outcome.ongoing();
}

/// O resultado do ponto de vista da pessoa: `win`, `loss` ou `draw`.
String resultFor(String humanColor, Outcome outcome) {
  assert(outcome.over);
  if (outcome.winner == null) return 'draw';
  return outcome.winner == humanColor ? 'win' : 'loss';
}
