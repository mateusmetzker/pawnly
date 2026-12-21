/// O motor de xadrez visto pelo app. As telas e os testes só conhecem este tipo; só
/// `engine_native.dart` importa o plugin `stockfish` (GPL-3.0).
abstract class ChessEngine {
  /// Carrega o motor. Falha com [EngineError] `load`.
  Future<void> init();

  /// O lance da CPU em [fen], em UCI, na força do nível [level] (1 a 8).
  Future<String> bestMove({required String fen, required int level});

  /// O melhor lance em força máxima, para a dica (PLY-07).
  Future<String> hint({required String fen});

  void dispose();
}

enum EngineFailure { load, timeout, crashed }

/// O motor não carregou, não respondeu a tempo ou respondeu algo que não é um lance (PLY-09).
class EngineError implements Exception {
  const EngineError(this.failure);
  final EngineFailure failure;

  @override
  String toString() => 'EngineError(${failure.name})';
}

/// PLY-09: sem resposta do motor por este tempo, a tela mostra "O computador não respondeu".
const Duration kEngineTimeout = Duration(seconds: 15);
