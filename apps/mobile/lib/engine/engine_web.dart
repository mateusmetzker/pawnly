import 'chess_engine.dart';

ChessEngine createEngine() => const _NoEngine();

/// Na web o app Flutter não tem motor: a web oficial do Pawnly é o app React.
class _NoEngine implements ChessEngine {
  const _NoEngine();

  @override
  Future<void> init() async => throw const EngineError(EngineFailure.load);

  @override
  Future<String> bestMove({required String fen, required int level}) async =>
      throw const EngineError(EngineFailure.load);

  @override
  Future<String> hint({required String fen}) async => throw const EngineError(EngineFailure.load);

  @override
  void dispose() {}
}
