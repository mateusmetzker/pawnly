import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/rules/game_outcome.dart';
import 'package:pawnly/rules/position.dart';

void main() {
  test('MOB-01 fim de partida: a posição inicial e um meio de jogo não encerram a partida', () {
    expect(outcomeOf(Position.start()).over, isFalse);
    expect(outcomeOf(Position.replay(['e2e4', 'e7e5', 'g1f3'])!).over, isFalse);
  });

  test('MOB-01 fim de partida: xeque-mate encerra, com vitória de quem deu o mate', () {
    final mated = Position.replay(['f2f3', 'e7e5', 'g2g4', 'd8h4'])!;
    final outcome = outcomeOf(mated);
    expect(outcome.over, isTrue);
    expect(outcome.reason, EndReason.checkmate);
    expect(outcome.winner, 'black');
    expect(resultFor('white', outcome), 'loss');
    expect(resultFor('black', outcome), 'win');
  });

  test('MOB-01 fim de partida: afogamento é empate', () {
    final outcome = outcomeOf(Position.tryFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')!);
    expect(outcome.over, isTrue);
    expect(outcome.reason, EndReason.stalemate);
    expect(outcome.winner, isNull);
    expect(resultFor('white', outcome), 'draw');
    expect(resultFor('black', outcome), 'draw');
  });

  test('MOB-01 fim de partida: a mesma posição pela terceira vez é empate por tripla repetição', () {
    const dance = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
    final twice = Position.replay([...dance])!;
    expect(outcomeOf(twice).over, isFalse, reason: 'a posição só apareceu duas vezes');
    final outcome = outcomeOf(Position.replay([...dance, ...dance])!);
    expect(outcome.over, isTrue);
    expect(outcome.reason, EndReason.threefold);
    expect(outcome.winner, isNull);
  });

  test('MOB-01 fim de partida: 50 lances de cada lado sem captura nem peão é empate', () {
    expect(outcomeOf(Position.tryFen('8/8/8/4k3/8/8/4K3/R7 w - - 99 80')!).over, isFalse);
    final outcome = outcomeOf(Position.tryFen('8/8/8/4k3/8/8/4K3/R7 w - - 100 80')!);
    expect(outcome.over, isTrue);
    expect(outcome.reason, EndReason.fiftyMoves);
    expect(outcome.winner, isNull);
  });

  test('MOB-01 fim de partida: material insuficiente é empate', () {
    for (final fen in ['8/8/8/4k3/8/8/4K3/8 w - - 0 1', '8/8/8/4k3/8/8/4KN2/8 w - - 0 1', '8/8/8/4k3/8/8/4KB2/8 b - - 0 1']) {
      final outcome = outcomeOf(Position.tryFen(fen)!);
      expect(outcome.over, isTrue, reason: fen);
      expect(outcome.reason, EndReason.insufficientMaterial, reason: fen);
      expect(outcome.winner, isNull);
    }
    expect(outcomeOf(Position.tryFen('8/8/8/4k3/8/8/4KR2/8 w - - 0 1')!).over, isFalse, reason: 'torre dá mate');
  });

  test('MOB-01 fim de partida: os motivos têm os nomes do contrato da api', () {
    expect([for (final reason in EndReason.values) reason.wire], [
      'checkmate',
      'stalemate',
      'threefold',
      'fifty_moves',
      'insufficient_material',
      'resignation',
    ]);
  });
}
