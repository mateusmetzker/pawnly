import 'dart:async';

import 'package:stockfish/stockfish.dart';

import '../rules/levels.dart';
import 'chess_engine.dart';

ChessEngine createEngine() => StockfishEngine();

/// O Stockfish do plugin `stockfish` (GPL-3.0), falado por UCI. É o único arquivo do app que
/// importa o plugin.
class StockfishEngine implements ChessEngine {
  Stockfish? _engine;
  Future<void>? _starting;

  /// Um pedido por vez: o motor tem uma entrada e uma saída só.
  Future<void> _queue = Future<void>.value();

  @override
  Future<void> init() => _starting ??= _start();

  Future<void> _start() async {
    try {
      final engine = await _open();
      _engine = engine;
      await _until(engine, 'uci', (line) => line == 'uciok', kEngineTimeout);
      await _until(engine, 'isready', (line) => line == 'readyok', kEngineTimeout);
    } catch (_) {
      _starting = null;
      _dropEngine();
      throw const EngineError(EngineFailure.load);
    }
  }

  /// O plugin só aceita um motor por vez. Logo depois de um `dispose`, o motor anterior ainda
  /// pode estar fechando: tenta de novo por um instante antes de desistir.
  Future<Stockfish> _open() async {
    for (var attempt = 0; ; attempt++) {
      try {
        return await stockfishAsync().timeout(kEngineTimeout);
      } on StateError {
        if (attempt >= 5) rethrow;
        await Future<void>.delayed(const Duration(milliseconds: 300));
      }
    }
  }

  void _dropEngine() {
    try {
      _engine?.dispose();
    } catch (_) {
      // O motor já tinha parado.
    }
    _engine = null;
  }

  /// Manda [command] e espera a primeira linha que satisfaz [done].
  Future<String> _until(Stockfish engine, String command, bool Function(String line) done, Duration limit) async {
    final found = Completer<String>();
    final subscription = engine.stdout.listen(
      (line) {
        if (!found.isCompleted && done(line.trim())) found.complete(line.trim());
      },
      onDone: () {
        if (!found.isCompleted) found.completeError(const EngineError(EngineFailure.crashed));
      },
    );
    try {
      engine.stdin = command;
      return await found.future.timeout(limit);
    } finally {
      await subscription.cancel();
    }
  }

  Future<String> _search({required String fen, required List<String> options, required String go, required int movetime}) {
    final result = _queue.then((_) => _searchNow(fen: fen, options: options, go: go, movetime: movetime));
    _queue = result.then<void>((_) {}, onError: (_) {});
    return result;
  }

  Future<String> _searchNow({required String fen, required List<String> options, required String go, required int movetime}) async {
    await init();
    final engine = _engine;
    if (engine == null) throw const EngineError(EngineFailure.load);
    try {
      for (final option in options) {
        engine.stdin = option;
      }
      engine.stdin = 'position fen $fen';
      // Se o `bestmove` não chegar em movetime + 1,5 s, o `stop` força a resposta.
      final nudge = Timer(Duration(milliseconds: movetime + 1500), () {
        try {
          engine.stdin = 'stop';
        } catch (_) {
          // O motor parou: o tempo limite abaixo cuida do erro.
        }
      });
      final String line;
      try {
        line = await _until(engine, go, (line) => line.startsWith('bestmove'), kEngineTimeout);
      } finally {
        nudge.cancel();
      }
      final parts = line.split(RegExp(r'\s+'));
      final move = parts.length > 1 ? parts[1] : '';
      if (!RegExp(r'^[a-h][1-8][a-h][1-8][qrbn]?$').hasMatch(move)) throw const EngineError(EngineFailure.crashed);
      return move;
    } on TimeoutException {
      // "Tentar de novo" recria o motor.
      _starting = null;
      _dropEngine();
      throw const EngineError(EngineFailure.timeout);
    } on EngineError {
      rethrow;
    } catch (_) {
      _starting = null;
      _dropEngine();
      throw const EngineError(EngineFailure.crashed);
    }
  }

  @override
  Future<String> bestMove({required String fen, required int level}) {
    final info = levelInfo(level);
    return _search(fen: fen, options: engineOptions(level), go: goCommand(level), movetime: info.movetime);
  }

  @override
  Future<String> hint({required String fen}) =>
      _search(fen: fen, options: kHintOptions, go: kHintGoCommand, movetime: kHintMovetime);

  @override
  void dispose() {
    _starting = null;
    _dropEngine();
  }
}
