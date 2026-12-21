import 'dart:async';

import 'chess_engine.dart';

/// Motor roteirizado para os testes: responde com os lances de [moves], na ordem, ou falha
/// quando [failure] está definido. Guarda cada pedido em [requests].
class FakeEngine implements ChessEngine {
  FakeEngine({List<String> moves = const [], this.hintMove = 'e2e4', this.delay = Duration.zero})
    : moves = List<String>.of(moves);

  final List<String> moves;
  String hintMove;
  Duration delay;

  /// Quando definido, o próximo pedido falha com este erro.
  EngineFailure? failure;

  /// Quando `true`, o pedido nunca responde: simula o motor travado.
  bool hang = false;

  final List<({String fen, int level})> requests = [];
  bool disposed = false;

  Future<void> _wait() async {
    if (hang) await Completer<void>().future;
    if (delay > Duration.zero) await Future<void>.delayed(delay);
    final error = failure;
    if (error != null) throw EngineError(error);
  }

  @override
  Future<void> init() async {
    if (failure == EngineFailure.load) throw const EngineError(EngineFailure.load);
  }

  @override
  Future<String> bestMove({required String fen, required int level}) async {
    requests.add((fen: fen, level: level));
    await _wait();
    if (moves.isEmpty) throw const EngineError(EngineFailure.crashed);
    return moves.removeAt(0);
  }

  @override
  Future<String> hint({required String fen}) async {
    await _wait();
    return hintMove;
  }

  @override
  void dispose() => disposed = true;
}
