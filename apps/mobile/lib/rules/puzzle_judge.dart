/// Regra 2 das cinco que o app reimplementa: o juiz do lance de quebra-cabeça.
library;

import '../api/models.dart';
import 'position.dart';

enum PuzzleVerdict { correct, wrong }

/// O lance é certo se for o esperado ou se der xeque-mate: num quebra-cabeça de mate com mais
/// de uma solução, qualquer mate vale (regra do Lichess). Lance ilegal é sempre errado.
PuzzleVerdict judgePuzzleMove(Position position, String uci, String expected) {
  final played = position.play(uci);
  if (played == null) return PuzzleVerdict.wrong;
  if (played.move.uci == expected || played.move.mate) return PuzzleVerdict.correct;
  return PuzzleVerdict.wrong;
}

/// Tempo até a resposta do adversário. PUZ-02 pede até 700 ms.
const Duration kPuzzleReply = Duration(milliseconds: 450);

/// Janela de dificuldade em volta do rating da pessoa (PUZ-05).
const int kPuzzleWindow = 100;

/// O próximo quebra-cabeça do lote guardado no aparelho: o primeiro que ainda está a até 100
/// pontos do rating atual e não foi resolvido. `null` quando o lote não tem mais nenhum.
Puzzle? nextFromBatch(List<Puzzle> batch, int rating, Iterable<String> solved) {
  final done = solved.toSet();
  for (final puzzle in batch) {
    if (done.contains(puzzle.id)) continue;
    if ((puzzle.rating - rating).abs() <= kPuzzleWindow) return puzzle;
  }
  return null;
}
