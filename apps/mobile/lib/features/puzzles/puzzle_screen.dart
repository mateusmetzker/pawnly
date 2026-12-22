import 'dart:async';

import 'package:flutter/material.dart';

import '../../api/api_client.dart';
import '../../api/models.dart';
import '../../app.dart';
import '../../board/board.dart';
import '../../data/events.dart';
import '../../l10n/texts.dart';
import '../../pip/pip.dart';
import '../../rules/levels.dart';
import '../../rules/position.dart';
import '../../rules/puzzle_judge.dart';
import '../../ui/kit.dart';
import '../../ui/sound.dart';
import '../../ui/theme.dart';

enum _Load { loading, ready, emptyOffline, emptyOnline, failed }

/// Um quebra-cabeça por vez, na dificuldade da pessoa (PUZ-01 a PUZ-06).
class PuzzleScreen extends StatefulWidget {
  const PuzzleScreen({super.key});

  @override
  State<PuzzleScreen> createState() => _PuzzleScreenState();
}

class _PuzzleScreenState extends State<PuzzleScreen> {
  _Load _load = _Load.loading;
  Puzzle? _puzzle;
  Position? _position;
  String? _lastMove;

  /// Qual lance da solução a pessoa precisa jogar agora.
  int _ply = 0;
  int _misses = 0;
  bool _hintUsed = false;
  String? _target;
  bool _wrong = false;
  bool _solved = false;
  bool _mated = false;
  bool _waitingReply = false;
  String? _solvedEventId;

  /// O nível da pessoa ao abrir o quebra-cabeça, para comemorar se subir (MAS-06).
  int _levelBefore = 1;

  /// Resolvidos nesta visita: não voltam antes de o servidor devolver a lista nova.
  final Set<String> _doneHere = {};
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _next();
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Set<String> _solvedIds() {
    final state = AppScope.read(context);
    return {
      ...?state.snapshot?.solvedIds,
      ..._doneHere,
      for (final event in state.pendingEvents)
        if (event.kind == EventKinds.puzzleSolved) event.payload['puzzleId'] as String,
    };
  }

  /// Escolhe o próximo do lote guardado; com menos de 5 úteis, busca outro lote na rede.
  Future<void> _next() async {
    _timer?.cancel();
    final state = AppScope.read(context);
    final rating = state.snapshot?.puzzleRating ?? 600;
    if (_load != _Load.loading) setState(() => _load = _Load.loading);
    var batch = state.puzzleBatch;
    final solved = _solvedIds();
    final useful = batch.where((puzzle) => !solved.contains(puzzle.id) && (puzzle.rating - rating).abs() <= kPuzzleWindow);
    var failure = _Load.emptyOnline;
    if (useful.length < 5) {
      try {
        final fresh = await state.api.nextPuzzles(rating: rating, exclude: solved.toList());
        if (!mounted) return;
        if (fresh.isNotEmpty) {
          batch = fresh;
          await state.savePuzzleBatch(fresh);
        }
      } on NetworkException {
        failure = _Load.emptyOffline;
      } on ApiException {
        failure = _Load.failed;
      }
    }
    if (!mounted) return;
    final puzzle = nextFromBatch(batch, rating, solved);
    final position = puzzle == null ? null : Position.tryFen(puzzle.fen);
    setState(() {
      if (puzzle == null || position == null) {
        _load = failure;
        _puzzle = null;
        return;
      }
      _load = _Load.ready;
      _puzzle = puzzle;
      _position = position;
      _lastMove = puzzle.lastMove;
      _ply = 0;
      final help = state.puzzleHelp(puzzle.id);
      _misses = help.misses;
      _hintUsed = help.hintUsed;
      _target = null;
      _wrong = false;
      _solved = false;
      _mated = false;
      _waitingReply = false;
      _solvedEventId = null;
      _levelBefore = state.snapshot?.level ?? 1;
    });
    if (_load == _Load.ready) playSound(GameSound.inicio);
  }

  void _attempt(String uci) {
    final puzzle = _puzzle;
    final position = _position;
    if (puzzle == null || position == null || _solved || _waitingReply) return;
    final played = position.play(uci);
    // Lance ilegal: a peça volta e nada muda (N1).
    if (played == null) return;
    if (judgePuzzleMove(position, uci, puzzle.solution[_ply]) == PuzzleVerdict.wrong) {
      // PUZ-03: avisa, devolve a peça e conta um erro.
      setState(() {
        _misses += 1;
        _wrong = true;
      });
      _saveHelp(puzzle);
      return;
    }
    final last = played.move.mate || _ply >= puzzle.solution.length - 1;
    setState(() {
      _position = played.position;
      _lastMove = played.move.uci;
      _target = null;
      _wrong = false;
      _mated = played.move.mate;
      if (last) {
        _solved = true;
      } else {
        _waitingReply = true;
      }
    });
    if (last) {
      playSound(GameSound.vitoria);
      unawaited(_recordSolved(puzzle));
    } else {
      // PUZ-02: a resposta do adversário vem em seguida, e a tela espera o próximo lance.
      _timer = Timer(kPuzzleReply, () => _reply(puzzle));
    }
  }

  void _reply(Puzzle puzzle) {
    final position = _position;
    if (!mounted || position == null) return;
    final reply = position.play(puzzle.solution[_ply + 1]);
    setState(() {
      _waitingReply = false;
      if (reply == null) {
        // Conteúdo com resposta ilegal não passa nos validadores; sem ela, o quebra-cabeça termina aqui.
        _solved = true;
      } else {
        _position = reply.position;
        _lastMove = reply.move.uci;
        _ply += 2;
      }
    });
    if (reply == null) {
      playSound(GameSound.vitoria);
      unawaited(_recordSolved(puzzle));
    }
  }

  Future<void> _recordSolved(Puzzle puzzle) async {
    _doneHere.add(puzzle.id);
    final state = AppScope.read(context);
    // Resolvido com erro ou dica: a posição volta na revisão (CLB-09).
    if (_misses > 0 || _hintUsed) {
      await state.record(EventKinds.mistakeMade, {
        'source': 'puzzle',
        'refId': puzzle.id,
        'step': 0,
        'fen': puzzle.fen,
        'expected': [puzzle.solution.first],
      });
    }
    final event = await state.record(EventKinds.puzzleSolved, {
      'puzzleId': puzzle.id,
      'puzzleRating': puzzle.rating,
      'misses': _misses,
      'hintUsed': _hintUsed,
    });
    await state.savePuzzleHelp(puzzle.id, null);
    if (mounted) setState(() => _solvedEventId = event.id);
  }

  /// PUZ-04: destaca a peça a mover e marca o quebra-cabeça como resolvido com ajuda.
  void _hint() {
    final puzzle = _puzzle;
    if (puzzle == null || _solved || _waitingReply) return;
    setState(() {
      _hintUsed = true;
      _wrong = false;
      _target = puzzle.solution[_ply].substring(0, 2);
    });
    _saveHelp(puzzle);
  }

  void _saveHelp(Puzzle puzzle) =>
      unawaited(AppScope.read(context).savePuzzleHelp(puzzle.id, (misses: _misses, hintUsed: _hintUsed)));

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    return ScreenFrame(
      child: PawnlyPage(
        tab: AppTab.treinar,
        onSelectTab: (tab) => goToTab(context, tab),
        bleed: _load == _Load.ready ? const {2} : const {},
        children: switch (_load) {
          _Load.loading => [_header(context, null), const Loading()],
          _Load.failed => [_header(context, null), LoadError(onRetry: _next)],
          _Load.emptyOffline => [
            const OfflineNotice(),
            _header(context, T.noPuzzlesTitle),
            PipEmpty(
              text: T.noPuzzlesOfflinePip,
              mood: PipMood.pensando,
              action: PButton(T.retry, icon: 'sync', onPressed: _next),
            ),
          ],
          _Load.emptyOnline => [
            _header(context, T.noPuzzlesTitle),
            PipEmpty(
              text: T.noPuzzlesPip,
              mood: PipMood.pensando,
              action: PButton(T.seeTrail, arrow: true, onPressed: () => goToTab(context, AppTab.trilha)),
            ),
          ],
          _Load.ready => _ready(context, state.snapshot),
        },
      ),
    );
  }

  Widget _header(BuildContext context, String? subtitle, {Widget? trailing}) => AppHeader(
    leading: const IcoSquare('puzzle', tone: IcoTone.ink),
    title: T.puzzleTitle,
    subtitle: subtitle,
    trailing: trailing,
  );

  List<Widget> _ready(BuildContext context, Snapshot? snapshot) {
    final state = AppScope.of(context);
    final puzzle = _puzzle!;
    final position = _position!;
    // O lado da pessoa é o de quem joga na posição inicial do quebra-cabeça.
    final side = Position.tryFen(puzzle.fen)!.turn;
    final rating = snapshot?.puzzleRating ?? 600;
    final last = snapshot?.lastPuzzle;
    final waiting = _solvedEventId != null && state.isPending(_solvedEventId!);
    // PUZ-06: a mudança do rating que o servidor calculou para este quebra-cabeça.
    final gain = _solved && !waiting && last != null && last.puzzleId == puzzle.id ? last.delta : null;
    final leveledUp = _solved && !waiting && snapshot != null && snapshot.level > _levelBefore;
    final canPlay = !_solved && !_waitingReply;
    final mate = puzzle.mateIn;
    return [
      _header(
        context,
        mate == null ? T.toMove[side]! : '${T.toMove[side]!} · ${T.mateIn(mate)}',
        // O ganho do rating aparece ao resolver: o lugar dele já fica reservado, e o tabuleiro não desce.
        trailing: ReserveSize(
          alignment: AlignmentDirectional.centerEnd,
          others: [Pill('${T.ratingPill(8888)} ${T.ratingGain(88)}', icon: 'chart')],
          child: Pill(
            gain == null ? T.ratingPill(rating) : '${T.ratingPill(rating)} ${T.ratingGain(gain)}',
            key: const ValueKey('puzzle-rating'),
            icon: 'chart',
          ),
        ),
      ),
      FeedbackBar(T.findBest(T.colorNames[side]!), icon: 'target'),
      BoardFrame(
        child: ChessBoard(
          key: ValueKey('puzzle-board-${puzzle.id}'),
          pieces: position.pieces,
          orientation: side,
          movable: canPlay ? (position.whiteToMove ? 'w' : 'b') : null,
          dests: canPlay ? position.legalDests() : const {},
          lastMove: _lastMove,
          quiet: _solved,
          target: _target,
          isPromotion: position.isPromotion,
          onMove: _attempt,
        ),
      ),
      if (leveledUp)
        PipSay(
          T.levelUpPip(snapshot.level, levelName(snapshot.level)),
          key: const ValueKey('puzzle-celebration'),
          mood: PipMood.vitoria,
          tone: SayTone.ok,
        )
      else if (_solved)
        PipSay(
          _hintUsed
              ? T.puzzleSolvedHint
              : (_misses > 0 ? T.puzzleSolvedRetry : (_mated ? T.puzzleSolvedMate : T.puzzleSolvedClean)),
          key: const ValueKey('puzzle-pip-ok'),
          mood: PipMood.feliz,
          tone: SayTone.ok,
        )
      else if (_wrong)
        const PipSay(T.puzzleWrongPip, key: ValueKey('puzzle-pip-wrong'), mood: PipMood.errou),
      if (waiting) const FeedbackBar(T.puzzleWaitingNetwork, icon: 'wifioff'),
      Row(
        children: [
          PIcon('x', size: context.em, color: context.tk.ink3),
          SizedBox(width: context.em * .4),
          Expanded(
            child: Text(T.misses(_misses), key: const ValueKey('puzzle-misses'), style: ts(context, size: .85, color: context.tk.ink3)),
          ),
          PIcon('scale', size: context.em, color: context.tk.ink3),
          SizedBox(width: context.em * .4),
          Text(T.puzzleSource(puzzle.license), style: ts(context, size: .85, color: context.tk.ink3)),
        ],
      ),
      ButtonRow(
        children: [
          PButton(T.hint, icon: 'bulb', ghost: true, onPressed: canPlay ? _hint : null),
          PButton(T.next, key: const ValueKey('puzzle-next'), arrow: true, onPressed: _waitingReply ? null : _next),
        ],
      ),
    ];
  }
}
