import 'package:chess/chess.dart' as ch;

/// A posição inicial do xadrez.
const String kStartFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/// Um lance já jogado, com o que a tela precisa para mostrá-lo.
class PlayedMove {
  const PlayedMove({
    required this.uci,
    required this.san,
    required this.piece,
    required this.captured,
    required this.promotion,
    required this.check,
    required this.mate,
  });

  /// Origem, destino e a peça da promoção: `g1f3`, `e7e8q`.
  final String uci;

  /// Notação algébrica com letras inglesas (N, B, R, Q, K).
  final String san;

  /// A peça movida: `p`, `n`, `b`, `r`, `q` ou `k`.
  final String piece;
  final String? captured;
  final String? promotion;
  final bool check;
  final bool mate;

  String get from => uci.substring(0, 2);
  String get to => uci.substring(2, 4);
}

class Played {
  const Played(this.position, this.move);
  final Position position;
  final PlayedMove move;
}

/// Uma posição de xadrez, imutável para quem usa. Toda mudança passa por [play], que só aceita
/// lance legal (N1): um lance recusado devolve `null` e deixa a posição como estava.
///
/// A legalidade vem do pacote `chess` (BSD-2). O histórico acompanha a posição, para a tripla
/// repetição.
class Position {
  Position._(this._chess);

  factory Position.start() => Position._(ch.Chess());

  final ch.Chess _chess;

  /// Lê um FEN completo. Devolve `null` se o FEN for inválido ou faltar um dos reis.
  static Position? tryFen(String fen) {
    if (ch.Chess.validate_fen(fen)['valid'] != true) return null;
    final chess = ch.Chess.fromFEN(fen);
    if (chess.kings[ch.Color.WHITE] == ch.Chess.EMPTY || chess.kings[ch.Color.BLACK] == ch.Chess.EMPTY) return null;
    return Position._(chess);
  }

  /// Refaz a posição jogando [moves] (UCI) desde o início. `null` se algum lance for ilegal.
  static Position? replay(Iterable<String> moves) {
    var position = Position.start();
    for (final uci in moves) {
      final played = position.play(uci);
      if (played == null) return null;
      position = played.position;
    }
    return position;
  }

  String get fen => _chess.fen;

  bool get whiteToMove => _chess.turn == ch.Color.WHITE;

  /// De quem é a vez: `white` ou `black`.
  String get turn => whiteToMove ? 'white' : 'black';

  /// Casa -> peça (`wp`, `bk`...), só das casas ocupadas.
  Map<String, String> get pieces {
    final result = <String, String>{};
    for (final square in ch.Chess.SQUARES.keys) {
      final piece = _chess.get(square as String);
      if (piece != null) result[square] = '${piece.color == ch.Color.WHITE ? 'w' : 'b'}${piece.type.name}';
    }
    return result;
  }

  static String _uciOf(ch.Move move) => '${move.fromAlgebraic}${move.toAlgebraic}${move.promotion?.name ?? ''}';

  /// Todos os lances legais, em UCI.
  List<String> legalMoves() => [for (final move in _chess.generate_moves()) _uciOf(move)];

  /// Casa de origem -> casas de destino legais.
  Map<String, Set<String>> legalDests() {
    final dests = <String, Set<String>>{};
    for (final move in _chess.generate_moves()) {
      dests.putIfAbsent(move.fromAlgebraic, () => <String>{}).add(move.toAlgebraic);
    }
    return dests;
  }

  /// Diz se ir de [from] para [to] é uma promoção, para a tela perguntar a peça.
  bool isPromotion(String from, String to) =>
      _chess.generate_moves().any((move) => move.fromAlgebraic == from && move.toAlgebraic == to && move.promotion != null);

  ch.Move? _find(String uci) {
    if (!RegExp(r'^[a-h][1-8][a-h][1-8][qrbn]?$').hasMatch(uci)) return null;
    final from = uci.substring(0, 2);
    final to = uci.substring(2, 4);
    final promotion = uci.length == 5 ? uci[4] : null;
    for (final move in _chess.generate_moves()) {
      if (move.fromAlgebraic == from && move.toAlgebraic == to && move.promotion?.name == promotion) return move;
    }
    return null;
  }

  Played _apply(ch.Move move) {
    final san = _chess.move_to_san(move);
    final next = _chess.copy()..make_move(move);
    return Played(
      Position._(next),
      PlayedMove(
        uci: _uciOf(move),
        san: san,
        piece: move.piece.name,
        captured: move.captured?.name,
        promotion: move.promotion?.name,
        check: next.in_check,
        mate: next.in_checkmate,
      ),
    );
  }

  /// A única porta de mudança de posição: joga [uci] se for legal, senão devolve `null`.
  Played? play(String uci) {
    final move = _find(uci);
    return move == null ? null : _apply(move);
  }

  /// Acha o lance legal que [san] descreve (SAN com letras inglesas), ou `null`.
  /// Aceita a notação com ou sem `+`, `#` e `x`, e com qualquer desambiguação válida.
  String? uciOfSan(String san) {
    final text = san.trim().replaceAll(RegExp(r'[+#!?]'), '').replaceAll('0', 'O');
    final moves = _chess.generate_moves();
    if (text == 'O-O' || text == 'O-O-O') {
      final flag = text == 'O-O' ? ch.Chess.BITS_KSIDE_CASTLE : ch.Chess.BITS_QSIDE_CASTLE;
      for (final move in moves) {
        if ((move.flags & flag) != 0) return _uciOf(move);
      }
      return null;
    }
    final match = RegExp(r'^([NBRQK])?([a-h])?([1-8])?x?([a-h][1-8])(?:=?([NBRQ]))?$').firstMatch(text);
    if (match == null) return null;
    final piece = (match.group(1) ?? 'P').toLowerCase();
    final file = match.group(2);
    final rank = match.group(3);
    final to = match.group(4)!;
    final promotion = match.group(5)?.toLowerCase();
    final found = [
      for (final move in moves)
        if (move.piece.name == piece &&
            move.toAlgebraic == to &&
            (file == null || move.fromAlgebraic[0] == file) &&
            (rank == null || move.fromAlgebraic[1] == rank) &&
            move.promotion?.name == promotion)
          move,
    ];
    return found.length == 1 ? _uciOf(found.single) : null;
  }

  bool get isCheck => _chess.in_check;
  bool get isCheckmate => _chess.in_checkmate;
  bool get isStalemate => _chess.in_stalemate;
  bool get isThreefold => _chess.in_threefold_repetition;

  /// 50 lances de cada lado sem captura nem lance de peão.
  bool get isFiftyMoves => _chess.half_moves >= 100;
  bool get isInsufficientMaterial => _chess.insufficient_material;
}
