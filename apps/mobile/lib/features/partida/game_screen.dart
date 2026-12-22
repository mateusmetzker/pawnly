import 'dart:async';

import 'package:flutter/material.dart';

import '../../api/models.dart';
import '../../app.dart';
import '../../board/board.dart';
import '../../data/events.dart';
import '../../engine/chess_engine.dart';
import '../../l10n/texts.dart';
import '../../pip/pip.dart';
import '../../rules/game_outcome.dart';
import '../../rules/levels.dart';
import '../../rules/notation.dart';
import '../../rules/opening_lesson.dart';
import '../aberturas/opening_training_screen.dart';
import '../../rules/position.dart';
import '../../ui/kit.dart';
import '../../ui/sound.dart';
import '../../ui/theme.dart';

enum _Mode { loading, setup, playing, over }

/// O computador "pensa" pelo menos isto: a resposta na mesma hora fazia os dois lances aparecerem juntos.
const Duration kCpuMinThink = Duration(milliseconds: 600);

/// A partida contra o computador (PLY-01 a PLY-10).
class GameScreen extends StatefulWidget {
  const GameScreen({super.key});

  @override
  State<GameScreen> createState() => _GameScreenState();
}

class _GameScreenState extends State<GameScreen> {
  _Mode _mode = _Mode.loading;

  // Escolhas da tela de começo (PLY-01).
  String _color = 'white';
  int _level = 1;

  GameDoc? _doc;
  Position _position = Position.start();
  List<String> _sans = const [];

  /// A CPU está pensando.
  bool _thinking = false;

  /// PLY-09: o motor não carregou ou não respondeu. [_retry] repete o pedido.
  bool _engineFailed = false;
  VoidCallback? _retry;
  String? _arrow;
  bool _confirmResign = false;
  bool _refused = false;
  ({String result, String reason})? _finish;

  /// Cada pedido ao motor leva um número; resposta de pedido antigo é descartada.
  int _request = 0;

  late final ChessEngine _engine;

  /// As aberturas do app, para reconhecer a partida. `null` enquanto o conteúdo não chegou inteiro.
  Aberturas? _aberturas;

  @override
  void initState() {
    super.initState();
    final scope = AppScope.scopeOf(context);
    _engine = scope.engine;
    // O motor carrega ao abrir a tela, para o primeiro lance caber no tempo (PLY-03).
    unawaited(_engine.init().then<void>((_) {}, onError: (_) {}));
    _level = scope.notifier!.snapshot?.level ?? 1;
    unawaited(_restore());
    unawaited(_carregarAberturas());
  }

  /// Sem o conteúdo, a partida segue sem nome e sem erro.
  Future<void> _carregarAberturas() async {
    final content = AppScope.read(context).content;
    try {
      final lista = await content.openings();
      final todas = [for (final item in lista) await content.opening(item.id)];
      if (mounted) setState(() => _aberturas = Aberturas(todas));
    } on Object {
      // fica sem nome
    }
  }

  /// O nome da abertura que está na mesa; tocar abre a aula dela, e a partida fica salva.
  List<Widget> _openingName(GameDoc doc) {
    final nome = _aberturas?.naPartida(doc.moves, doc.humanColor);
    if (nome == null) return const [];
    return [
      PButton(
        T.aberturaNaPartida(nome.name, nome.variationName),
        key: const ValueKey('game-opening'),
        icon: 'book',
        ghost: true,
        compact: true,
        onPressed: () => openScreen(
          context,
          OpeningTrainingScreen(openingId: nome.openingId, variationId: nome.variationId),
        ),
      ),
    ];
  }

  @override
  void dispose() {
    _request++;
    super.dispose();
  }

  /// PLY-08: reabrir retoma a partida em andamento na mesma posição.
  Future<void> _restore() async {
    final doc = await AppScope.read(context).loadGame();
    if (!mounted) return;
    final position = doc != null && doc.inProgress ? Position.replay(doc.moves) : null;
    if (doc == null || position == null) {
      // Sem partida salva, ou partida que não refaz: começa do zero.
      setState(() => _mode = _Mode.setup);
      return;
    }
    setState(() {
      _doc = doc;
      _position = position;
      _sans = _sansOf(doc.moves);
      _mode = _Mode.playing;
    });
    if (position.turn != doc.humanColor) _cpuMove();
  }

  static List<String> _sansOf(List<String> moves) {
    final sans = <String>[];
    var position = Position.start();
    for (final uci in moves) {
      final played = position.play(uci);
      if (played == null) break;
      sans.add(played.move.san);
      position = played.position;
    }
    return sans;
  }

  Future<void> _save(GameDoc doc) => AppScope.read(context).saveGame(doc);

  void _start() {
    final state = AppScope.read(context);
    final color = _color == 'random' ? (state.random.nextBool() ? 'white' : 'black') : _color;
    final doc = GameDoc(
      gameId: uuidV4(state.random),
      status: 'in_progress',
      level: _level,
      humanColor: color,
      allowTakeback: true,
      moves: const [],
      updatedAt: instantOf(state.now()),
    );
    setState(() {
      _doc = doc;
      _position = Position.start();
      _sans = const [];
      _finish = null;
      _arrow = null;
      _engineFailed = false;
      _confirmResign = false;
      _refused = false;
      _mode = _Mode.playing;
    });
    playSound(GameSound.inicio);
    unawaited(_save(doc));
    if (color == 'black') _cpuMove();
  }

  /// Aplica um lance já conferido, grava a partida e vê se ela acabou.
  void _apply(Played played) {
    final state = AppScope.read(context);
    final doc = _doc!.copyWith(moves: [..._doc!.moves, played.move.uci], updatedAt: instantOf(state.now()));
    setState(() {
      _doc = doc;
      _position = played.position;
      _sans = [..._sans, played.move.san];
      _arrow = null;
      _refused = false;
    });
    final outcome = outcomeOf(played.position);
    if (outcome.over) {
      // PLY-04: fim automático, com o resultado e o motivo.
      _end(resultFor(doc.humanColor, outcome), outcome.reason!.wire);
    } else {
      // PLY-08: a partida é gravada depois de cada lance.
      unawaited(_save(doc));
    }
  }

  void _humanMove(String uci) {
    final doc = _doc;
    if (doc == null || _mode != _Mode.playing || _thinking || _position.turn != doc.humanColor) return;
    final played = _position.play(uci);
    if (played == null) {
      // PLY-02: lance ilegal é recusado, a peça volta e a posição não muda.
      setState(() => _refused = true);
      return;
    }
    _apply(played);
    if (_mode == _Mode.playing) _cpuMove();
  }

  Future<void> _cpuMove() async {
    final doc = _doc;
    if (doc == null) return;
    final request = ++_request;
    setState(() {
      _thinking = true;
      _engineFailed = false;
    });
    final pensando = Future<void>.delayed(kCpuMinThink);
    try {
      final uci = await _engine.bestMove(fen: _position.fen, level: doc.level).timeout(
        kEngineTimeout,
        onTimeout: () => throw const EngineError(EngineFailure.timeout),
      );
      await pensando;
      if (!mounted || request != _request) return;
      final played = _position.play(uci);
      // Lance do motor que as regras recusam conta como falha do motor.
      if (played == null) throw const EngineError(EngineFailure.crashed);
      setState(() => _thinking = false);
      _apply(played);
    } on EngineError {
      if (!mounted || request != _request) return;
      // PLY-09: "O computador não respondeu", com "Tentar de novo", e a posição fica.
      setState(() {
        _thinking = false;
        _engineFailed = true;
        _retry = _cpuMove;
      });
    }
  }

  /// PLY-07: a dica destaca a origem e o destino do melhor lance do motor.
  Future<void> _hint() async {
    final doc = _doc;
    if (doc == null || _thinking || _position.turn != doc.humanColor) return;
    final request = ++_request;
    try {
      final uci = await _engine.hint(fen: _position.fen).timeout(
        kEngineTimeout,
        onTimeout: () => throw const EngineError(EngineFailure.timeout),
      );
      if (!mounted || request != _request) return;
      if (_position.play(uci) == null) throw const EngineError(EngineFailure.crashed);
      setState(() => _arrow = uci);
    } on EngineError {
      if (!mounted || request != _request) return;
      setState(() {
        _engineFailed = true;
        _retry = _hint;
      });
    }
  }

  /// PLY-06: volta o último lance da pessoa e a resposta da CPU, se já veio. Se a CPU ainda
  /// pensa, o pedido é cancelado.
  void _takeBack() {
    final doc = _doc;
    if (doc == null || _mode != _Mode.playing || doc.moves.isEmpty) return;
    final humanToMove = _position.turn == doc.humanColor;
    final drop = humanToMove ? 2 : 1;
    if (doc.moves.length < drop) return;
    _request++;
    final moves = doc.moves.sublist(0, doc.moves.length - drop);
    final position = Position.replay(moves);
    if (position == null) return;
    final next = doc.copyWith(moves: moves, updatedAt: instantOf(AppScope.read(context).now()));
    setState(() {
      _doc = next;
      _position = position;
      _sans = _sansOf(moves);
      _thinking = false;
      _engineFailed = false;
      _arrow = null;
      _refused = false;
    });
    unawaited(_save(next));
  }

  void _end(String result, String reason) {
    final state = AppScope.read(context);
    _request++;
    playSound(resultSound(result));
    final doc = _doc!.copyWith(status: 'finished', updatedAt: instantOf(state.now()));
    setState(() {
      _doc = doc;
      _thinking = false;
      _confirmResign = false;
      _finish = (result: result, reason: reason);
      _mode = _Mode.over;
    });
    unawaited(_save(doc));
    // PLY-10: a partida terminada conta uma atividade do dia.
    unawaited(
      state.record(EventKinds.gameFinished, {
        'gameId': doc.gameId,
        'level': doc.level,
        'color': doc.humanColor,
        'result': result,
        'reason': reason,
        'plies': doc.moves.length,
      }),
    );
  }

  @override
  Widget build(BuildContext context) => ScreenFrame(
    child: PawnlyPage(
      tab: AppTab.treinar,
      onSelectTab: (tab) => goToTab(context, tab),
      bleed: _mode == _Mode.playing || _mode == _Mode.over ? const {1} : const {},
      children: switch (_mode) {
        _Mode.loading => [_header(T.noSavedGame), const Loading()],
        _Mode.setup => _setup(context),
        _Mode.playing => _playing(context),
        _Mode.over => _over(context),
      },
    ),
  );

  Widget _header(String subtitle, {Widget? trailing}) => AppHeader(
    leading: const IcoSquare('knight', tone: IcoTone.ink),
    title: T.gameTitle,
    subtitle: subtitle,
    trailing: trailing,
  );

  List<Widget> _setup(BuildContext context) {
    final em = context.em;
    return [
      _header(T.noSavedGame),
      // MAS-08: sem partida, o Pip diz o porquê e a tela oferece a ação.
      const PipSay(T.noGamePip, key: ValueKey('game-empty-pip')),
      GlassCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(T.yourColor, style: ts(context, weight: FontWeight.w500)),
            SizedBox(height: em * .5),
            Segmented<String>(
              label: T.yourColor,
              options: const [('white', T.colorWhite), ('black', T.colorBlack), ('random', T.colorRandom)],
              value: _color,
              onChanged: (value) => setState(() => _color = value),
            ),
            SizedBox(height: em),
            Row(
              children: [
                Expanded(child: Text(T.cpuLevel, style: ts(context, weight: FontWeight.w500))),
                Text(
                  T.cpuRating(levelInfo(_level).label),
                  key: const ValueKey('level-name'),
                  style: ts(context, size: .85, color: context.tk.ink3),
                ),
              ],
            ),
            SizedBox(height: em * .5),
            LevelPicker(
              value: _level,
              labels: [for (final level in kLevels) level.label],
              onChanged: (value) => setState(() => _level = value),
            ),
            SizedBox(height: em * .5),
            Text(T.ratingNote, style: ts(context, size: .8, color: context.tk.ink3)),
          ],
        ),
      ),
      PButton(T.startGame, key: const ValueKey('start-game'), arrow: true, onPressed: _start),
    ];
  }

  List<Widget> _playing(BuildContext context) {
    final doc = _doc!;
    final yourTurn = !_thinking && _position.turn == doc.humanColor;
    final canAct = yourTurn && !_engineFailed;
    return [
      _header(
        T.cpuRating(levelInfo(doc.level).label),
        // O selo reserva o tamanho do maior texto: o título não quebra diferente de um lance para outro.
        trailing: ReserveSize(
          alignment: AlignmentDirectional.centerEnd,
          others: const [Pill(T.yourTurn), Pill(T.cpuTurn)],
          child: Pill(yourTurn ? T.yourTurn : T.cpuTurn, key: const ValueKey('turn'), accent: yourTurn),
        ),
      ),
      _board(doc, movable: canAct),
      MoveList([for (final san in _sans) sanPtBr(san)]),
      if (_engineFailed)
        FeedbackBar(
          T.engineFailed,
          key: const ValueKey('engine-failed'),
          tone: FeedbackTone.no,
          icon: 'cpu',
          trailing: PButton(T.retry, key: const ValueKey('engine-retry'), compact: true, onPressed: () => _retry?.call()),
        )
      else if (_refused)
        const FeedbackBar(T.illegalMove, key: ValueKey('illegal'), tone: FeedbackTone.no, icon: 'undo')
      else
        ReserveSize(
          sizing: StackFit.passthrough,
          others: [
            const FeedbackBar(T.computerThinking, icon: 'cpu'),
            FeedbackBar(T.cpuAtRating(levelInfo(doc.level).label), icon: 'cpu'),
          ],
          child: FeedbackBar(_thinking ? T.computerThinking : T.cpuAtRating(levelInfo(doc.level).label), icon: 'cpu'),
        ),
      if (_confirmResign)
        // PLY-05: desistir pede confirmação.
        FeedbackBar(
          T.resignConfirm,
          key: const ValueKey('resign-confirm'),
          tone: FeedbackTone.no,
          icon: 'flag',
          trailing: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              PButton(
                T.no,
                key: const ValueKey('resign-no'),
                ghost: true,
                compact: true,
                onPressed: () => setState(() => _confirmResign = false),
              ),
              SizedBox(width: context.em * .4),
              PButton(
                T.yes,
                key: const ValueKey('resign-yes'),
                compact: true,
                onPressed: () => _end('loss', EndReason.resignation.wire),
              ),
            ],
          ),
        ),
      ButtonRow(
        children: [
          PButton(
            T.hint,
            key: const ValueKey('game-hint'),
            icon: 'bulb',
            ghost: true,
            compact: true,
            // Enquanto o computador pensa o botão não muda de cara (piscava a cada lance); o toque não faz nada.
            onPressed: _engineFailed ? null : _hint,
          ),
          PButton(
            T.takeBack,
            key: const ValueKey('take-back'),
            icon: 'undo',
            ghost: true,
            compact: true,
            onPressed: doc.allowTakeback && doc.moves.length >= (_position.turn == doc.humanColor ? 2 : 1) ? _takeBack : null,
          ),
          PButton(
            T.resign,
            key: const ValueKey('resign'),
            icon: 'flag',
            ghost: true,
            compact: true,
            onPressed: () => setState(() => _confirmResign = true),
          ),
        ],
      ),
      // Depois dos botões: o nome aparece no meio da partida e não pode empurrar o que se usa a cada lance.
      ..._openingName(doc),
    ];
  }

  Widget _board(GameDoc doc, {required bool movable}) => BoardFrame(
    child: ChessBoard(
      key: ValueKey('game-board-${doc.gameId}'),
      pieces: _position.pieces,
      orientation: doc.humanColor,
      movable: movable ? (doc.humanColor == 'white' ? 'w' : 'b') : null,
      dests: movable ? _position.legalDests() : const {},
      lastMove: doc.moves.isEmpty ? null : doc.moves.last,
      // O lance que encerra a partida toca o resultado, não o da peça.
      quiet: _mode == _Mode.over,
      arrow: _arrow,
      isPromotion: _position.isPromotion,
      onMove: _humanMove,
      label: T.gameBoard(T.toMove[_position.turn]!),
    ),
  );

  List<Widget> _over(BuildContext context) {
    final doc = _doc!;
    final finish = _finish!;
    final em = context.em;
    return [
      _header(T.gameOverTitle),
      _board(doc, movable: false),
      // PLY-04: o resultado e o motivo, em PT-BR.
      GlassCard(
        night: true,
        child: Builder(
          builder: (context) => Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                T.results[finish.result]!,
                key: const ValueKey('game-result'),
                style: ts(context, size: 2, weight: FontWeight.w500, height: 1.1, spacing: -.03),
              ),
              Text(
                T.reasons[finish.reason]!,
                key: const ValueKey('game-reason'),
                style: ts(context, size: .92, color: context.tk.onNight2),
              ),
            ],
          ),
        ),
      ),
      PipSay(
        T.gamePips[finish.result]!,
        key: const ValueKey('game-over-pip'),
        mood: finish.result == 'loss' ? PipMood.pensando : PipMood.feliz,
        tone: finish.result == 'win' ? SayTone.ok : SayTone.plain,
      ),
      ..._openingName(doc),
      // PLY-10: a lista dos lances em notação algébrica.
      GlassCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const CardTitle(T.gameMoves, icon: 'list'),
            SizedBox(height: em * .5),
            MoveList([for (final san in _sans) sanPtBr(san)]),
          ],
        ),
      ),
      PButton(T.newGame, key: const ValueKey('new-game'), arrow: true, onPressed: () => setState(() => _mode = _Mode.setup)),
      PButton(T.backToTrain, ghost: true, onPressed: () => goToTab(context, AppTab.treinar)),
    ];
  }
}
