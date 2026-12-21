import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/rules/notation.dart';
import 'package:pawnly/rules/position.dart';

void main() {
  test('MOB-01 tabuleiro: lance ilegal é recusado e a posição fica igual', () {
    final position = Position.start();
    final before = position.fen;
    for (final uci in ['e2e5', 'e1e2', 'a1a5', 'e7e5', 'e2e4q', 'zz', '']) {
      expect(position.play(uci), isNull, reason: uci);
    }
    expect(position.fen, before);
    expect(position.pieces.length, 32);
  });

  test('MOB-01 tabuleiro: lance legal devolve a posição nova e não mexe na anterior', () {
    final start = Position.start();
    final played = start.play('g1f3')!;
    expect(played.move.san, 'Nf3');
    expect(played.move.piece, 'n');
    expect(played.position.pieces['f3'], 'wn');
    expect(played.position.pieces.containsKey('g1'), isFalse);
    expect(played.position.turn, 'black');
    expect(start.pieces['g1'], 'wn');
    expect(start.turn, 'white');
  });

  test('MOB-01 tabuleiro: os destinos legais de cada peça vêm das regras', () {
    final dests = Position.start().legalDests();
    expect(dests['g1'], {'f3', 'h3'});
    expect(dests['e2'], {'e3', 'e4'});
    expect(dests.containsKey('e1'), isFalse);
    expect(Position.start().legalMoves().length, 20);
  });

  test('MOB-01 tabuleiro: promoção exige a peça e o roque leva a torre junto', () {
    final promo = Position.tryFen('8/4P1k1/8/8/8/8/8/4K3 w - - 0 1')!;
    expect(promo.isPromotion('e7', 'e8'), isTrue);
    expect(promo.play('e7e8'), isNull, reason: 'sem a peça da promoção não é lance');
    expect(promo.play('e7e8q')!.position.pieces['e8'], 'wq');
    expect(promo.play('e7e8n')!.move.san, 'e8=N+', reason: 'o cavalo em e8 dá xeque no rei em g7');

    final castle = Position.tryFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1')!;
    final short = castle.play('e1g1')!;
    expect(short.move.san, 'O-O');
    expect(short.position.pieces['g1'], 'wk');
    expect(short.position.pieces['f1'], 'wr');
  });

  test('MOB-01 tabuleiro: FEN inválido ou sem um dos reis não vira posição', () {
    expect(Position.tryFen('isto não é FEN'), isNull);
    expect(Position.tryFen('8/8/8/4p3/8/8/8/6N1 w - - 0 1'), isNull);
    expect(Position.tryFen('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1'), isNotNull);
  });

  test('MOB-01 tabuleiro: refazer uma partida para no primeiro lance ilegal', () {
    expect(Position.replay(['e2e4', 'e7e5', 'g1f3'])!.fen, startsWith('rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/'));
    expect(Position.replay(['e2e4', 'e2e4']), isNull);
  });

  test('MOB-01 notação: o lance da linha em SAN vira o lance legal certo', () {
    final position = Position.replay(['e2e4', 'e7e5', 'g1f3', 'b8c6'])!;
    expect(position.uciOfSan('Bc4'), 'f1c4');
    expect(position.uciOfSan('O-O'), isNull, reason: 'o bispo ainda está em f1');
    expect(position.uciOfSan('Nc3'), 'b1c3');
    expect(position.uciOfSan('Nxe5'), 'f3e5');
    expect(position.uciOfSan('Qh5'), isNull, reason: 'a dama não chega em h5 com o cavalo em f3');
    final mate = Position.replay(['f2f3', 'e7e5', 'g2g4'])!;
    expect(mate.uciOfSan('Qh4#'), 'd8h4');
    expect(mate.uciOfSan('Qh4'), 'd8h4');
  });

  test('MOB-01 notação: os lances aparecem com as letras das peças em português', () {
    expect(sanPtBr('Nf3'), 'Cf3');
    expect(sanPtBr('Rxe1+'), 'Txe1+');
    expect(sanPtBr('e8=Q#'), 'e8=D#');
    expect(sanPtBr('Kg1'), 'Rg1');
    expect(sanPtBr('Bc4'), 'Bc4');
    expect(sanPtBr('O-O-O'), 'O-O-O');
    expect(sanPtBr('e4'), 'e4');
    expect(moveListPtBr(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']), '1. e4 e5 2. Cf3 Cc6 3. Bb5');
  });

  test('MOB-01 notação: o lance digitado vale em coordenadas, em português ou em inglês', () {
    final start = Position.start();
    expect(parseTypedMove('g1f3', start), 'g1f3');
    expect(parseTypedMove('g1-f3', start), 'g1f3');
    expect(parseTypedMove('Cf3', start), 'g1f3');
    expect(parseTypedMove('Nf3', start), 'g1f3');
    expect(parseTypedMove(' e4 ', start), 'e2e4');
    expect(parseTypedMove('Cf6', start), isNull, reason: 'lance das Pretas');
    expect(parseTypedMove('xyz', start), isNull);
    expect(parseTypedMove('', start), isNull);
    // "R" é Rei em português e Torre em inglês: tenta primeiro o Rei.
    final both = Position.tryFen('4k3/8/8/8/8/8/8/R3K3 w - - 0 1')!;
    expect(parseTypedMove('Rd1', both), 'e1d1');
    expect(parseTypedMove('Td1', both), 'a1d1');
    expect(parseTypedMove('Ra5', both), 'a1a5', reason: 'o rei não chega em a5: vale a torre');
    final promo = Position.tryFen('8/4P1k1/8/8/8/8/8/4K3 w - - 0 1')!;
    expect(parseTypedMove('e8=D', promo), 'e7e8q');
    expect(parseTypedMove('e7e8q', promo), 'e7e8q');
    expect(parseTypedMove('e7e8t', promo), 'e7e8r');
  });
}
