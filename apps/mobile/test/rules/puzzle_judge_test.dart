import 'package:flutter_test/flutter_test.dart';
import 'package:pawnly/api/models.dart';
import 'package:pawnly/rules/position.dart';
import 'package:pawnly/rules/puzzle_judge.dart';

Puzzle puzzle(String id, int rating) => Puzzle.fromJson({
  'id': id,
  'fen': '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
  'lastMove': 'g7g8',
  'solution': ['a1a8'],
  'rating': rating,
  'goal': {'type': 'mate', 'moves': 1},
  'themes': ['mateIn1'],
  'source': 'lichess',
  'sourceUrl': 'https://lichess.org/training/$id',
  'license': 'CC0-1.0',
});

void main() {
  // Torres em a1 e e1 contra o rei em g8 preso pelos próprios peões: Ta8 e Te8 dão mate.
  final twoMates = Position.tryFen('6k1/5ppp/8/8/8/8/5PPP/R3R1K1 w - - 0 1')!;
  // Meio de jogo sem mate à vista.
  final quiet = Position.tryFen('r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3')!;

  test('MOB-01 juiz do quebra-cabeça: o lance esperado é certo', () {
    expect(judgePuzzleMove(twoMates, 'a1a8', 'a1a8'), PuzzleVerdict.correct);
    expect(judgePuzzleMove(quiet, 'g8f6', 'g8f6'), PuzzleVerdict.correct);
  });

  test('MOB-01 juiz do quebra-cabeça: lance diferente do esperado e sem mate é errado', () {
    expect(judgePuzzleMove(quiet, 'f8c5', 'g8f6'), PuzzleVerdict.wrong);
    expect(judgePuzzleMove(twoMates, 'a1a7', 'a1a8'), PuzzleVerdict.wrong);
  });

  test('MOB-01 juiz do quebra-cabeça: no lance final qualquer xeque-mate vale, mesmo fora da solução', () {
    expect(judgePuzzleMove(twoMates, 'e1e8', 'a1a8'), PuzzleVerdict.correct);
  });

  test('MOB-01 juiz do quebra-cabeça: xeque que não é mate não vale como solução', () {
    // Dh5+ dá xeque, mas o rei escapa: não é mate nem o lance esperado.
    final position = Position.tryFen('rnbqkbnr/ppppp1pp/8/5p2/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2')!;
    final check = position.play('d1h5')!;
    expect(check.move.check, isTrue);
    expect(check.move.mate, isFalse);
    expect(judgePuzzleMove(position, 'd1h5', 'e4f5'), PuzzleVerdict.wrong);
  });

  test('MOB-01 juiz do quebra-cabeça: lance ilegal é errado e a posição não muda', () {
    final before = twoMates.fen;
    expect(judgePuzzleMove(twoMates, 'a1b3', 'a1a8'), PuzzleVerdict.wrong);
    expect(twoMates.fen, before);
  });

  test('MOB-01 quebra-cabeças: a resposta do adversário cabe nos 700 ms do critério', () {
    expect(kPuzzleReply, lessThanOrEqualTo(const Duration(milliseconds: 700)));
  });

  test('MOB-01 quebra-cabeças: o próximo do lote fica a até 100 pontos do rating e ainda não foi resolvido', () {
    final batch = [puzzle('longe', 900), puzzle('feito', 640), puzzle('borda', 700), puzzle('perto', 610)];
    expect(nextFromBatch(batch, 600, const ['feito'])!.id, 'borda');
    expect(nextFromBatch(batch, 600, const ['feito', 'borda'])!.id, 'perto');
    expect(nextFromBatch(batch, 850, const [])!.id, 'longe');
  });

  test('MOB-01 quebra-cabeças: lote sem item na janela ou todo resolvido não devolve nada', () {
    final batch = [puzzle('a', 900), puzzle('b', 640)];
    expect(nextFromBatch(batch, 1200, const []), isNull);
    expect(nextFromBatch(batch, 650, const ['b']), isNull);
    expect(nextFromBatch(const [], 600, const []), isNull);
  });
}
