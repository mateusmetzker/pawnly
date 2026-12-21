/// Regra 3 das cinco que o app reimplementa: seguir a linha da abertura.
///
/// A CPU não usa o motor no treino: sorteia uma variação do repertório e joga os lances dela.
library;

import '../api/models.dart';
import 'position.dart';

/// Sorteia a variação do treino pelo peso, fora a do treino anterior (OPN-02). Com uma só
/// variação, usa ela. [rng] devolve um número em [0, 1).
OpeningVariation? pickVariation(List<OpeningVariation> variations, String? lastId, double Function() rng) {
  if (variations.isEmpty) return null;
  final others = [for (final variation in variations) if (variation.id != lastId) variation];
  final pool = others.isEmpty ? variations : others;
  final total = pool.fold<double>(0, (sum, variation) => sum + variation.weight);
  var mark = rng() * total;
  for (final variation in pool) {
    mark -= variation.weight;
    if (mark < 0) return variation;
  }
  return pool.last;
}

enum TrainingStatus {
  /// Espera o lance da pessoa.
  yourTurn,

  /// A CPU vai jogar o próximo lance da linha.
  cpuTurn,

  /// A pessoa jogou um lance que não é o do livro (N6): o treino para e explica.
  offBook,

  /// O treino acabou: a linha chegou ao fim, ou a pessoa saiu do livro e seguiu mesmo assim.
  done,
}

class TrainingState {
  const TrainingState({
    required this.variation,
    required this.humanColor,
    required this.position,
    required this.ply,
    required this.status,
    this.lastMove,
    this.book,
    this.strayUci,
    this.left = false,
  });

  /// Começa o treino de [variation] para quem joga de [humanColor] (`white` ou `black`).
  factory TrainingState.start(OpeningVariation variation, String humanColor) {
    final position = Position.start();
    return TrainingState(
      variation: variation,
      humanColor: humanColor,
      position: position,
      ply: 0,
      status: _statusAt(variation, 0, position, humanColor),
    );
  }

  final OpeningVariation variation;
  final String humanColor;
  final Position position;

  /// Quantos lances da linha já foram jogados.
  final int ply;
  final TrainingStatus status;

  /// O último lance jogado no tabuleiro, em UCI.
  final String? lastMove;

  /// Em [TrainingStatus.offBook]: o lance do livro e o porquê dele, do mesmo nó do conteúdo.
  final OpeningMove? book;

  /// Em [TrainingStatus.offBook]: o lance que a pessoa tentou.
  final String? strayUci;

  /// `true` quando o treino acabou por "Continuar mesmo assim" (DA-03): a variação não conta como vista.
  final bool left;

  /// A linha chegou ao fim: a variação conta como vista (OPN-08).
  bool get completed => status == TrainingStatus.done && !left;

  /// Os lances já jogados, com a explicação de cada um.
  List<OpeningMove> get played => variation.line.sublist(0, ply);

  static TrainingStatus _statusAt(OpeningVariation variation, int ply, Position position, String humanColor) {
    if (ply >= variation.line.length) return TrainingStatus.done;
    return position.turn == humanColor ? TrainingStatus.yourTurn : TrainingStatus.cpuTurn;
  }
}

sealed class TrainingAction {
  const TrainingAction();
}

/// A pessoa jogou [uci] no tabuleiro.
class TrainingMove extends TrainingAction {
  const TrainingMove(this.uci);
  final String uci;
}

/// A CPU joga o próximo lance da linha.
class TrainingCpu extends TrainingAction {
  const TrainingCpu();
}

/// "Desfazer": volta ao lance, com a posição como estava.
class TrainingUndo extends TrainingAction {
  const TrainingUndo();
}

/// "Continuar mesmo assim": encerra o treino sem marcar a variação (DA-03).
class TrainingLeave extends TrainingAction {
  const TrainingLeave();
}

TrainingState _advance(TrainingState state) {
  final node = state.variation.line[state.ply];
  final uci = state.position.uciOfSan(node.san);
  final played = uci == null ? null : state.position.play(uci);
  // Conteúdo com lance ilegal não passa nos validadores; se chegar aqui, o treino acaba sem contar.
  if (played == null) {
    return TrainingState(
      variation: state.variation,
      humanColor: state.humanColor,
      position: state.position,
      ply: state.ply,
      status: TrainingStatus.done,
      lastMove: state.lastMove,
      left: true,
    );
  }
  final ply = state.ply + 1;
  return TrainingState(
    variation: state.variation,
    humanColor: state.humanColor,
    position: played.position,
    ply: ply,
    status: TrainingState._statusAt(state.variation, ply, played.position, state.humanColor),
    lastMove: played.move.uci,
  );
}

/// A máquina do treino (OPN-03 a OPN-08, N6).
///
/// - Na vez da pessoa, o lance do livro avança a linha; qualquer outro leva a `offBook`, que
///   guarda o lance do livro e o porquê dele. A posição não muda.
/// - Em `offBook` só valem "Desfazer" e "Continuar mesmo assim". A CPU não joga nesse estado.
/// - Na vez da CPU, ela joga o lance da linha.
/// - Ação que não vale no estado atual devolve o estado como veio.
TrainingState trainingReduce(TrainingState state, TrainingAction action) {
  switch (state.status) {
    case TrainingStatus.yourTurn:
      if (action is! TrainingMove) return state;
      final node = state.variation.line[state.ply];
      if (state.position.uciOfSan(node.san) == action.uci) return _advance(state);
      return TrainingState(
        variation: state.variation,
        humanColor: state.humanColor,
        position: state.position,
        ply: state.ply,
        status: TrainingStatus.offBook,
        lastMove: state.lastMove,
        book: node,
        strayUci: action.uci,
      );
    case TrainingStatus.cpuTurn:
      return action is TrainingCpu ? _advance(state) : state;
    case TrainingStatus.offBook:
      if (action is TrainingUndo) {
        return TrainingState(
          variation: state.variation,
          humanColor: state.humanColor,
          position: state.position,
          ply: state.ply,
          status: TrainingStatus.yourTurn,
          lastMove: state.lastMove,
        );
      }
      if (action is TrainingLeave) {
        return TrainingState(
          variation: state.variation,
          humanColor: state.humanColor,
          position: state.position,
          ply: state.ply,
          status: TrainingStatus.done,
          lastMove: state.lastMove,
          left: true,
        );
      }
      return state;
    case TrainingStatus.done:
      return state;
  }
}
