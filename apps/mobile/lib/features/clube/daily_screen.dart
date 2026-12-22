import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../app.dart';
import '../../board/board.dart';
import '../../data/events.dart';
import '../../l10n/texts.dart';
import '../../pip/pip.dart';
import '../../rules/notation.dart';
import '../../rules/position.dart';
import '../../ui/kit.dart';
import '../../ui/sound.dart';
import '../../ui/theme.dart';

class DailyPuzzle {
  const DailyPuzzle(this.id, this.fen, this.solution);
  final String id;
  final String fen;
  final String solution;
}

/// O mesmo rodízio da web: um mate por dia, pela data do aparelho.
DailyPuzzle dailyPuzzleOf(List<DailyPuzzle> list, String today) {
  final days = DateTime.parse('${today}T00:00:00Z').difference(DateTime.utc(2026)).inDays;
  return list[days % list.length];
}

Future<List<DailyPuzzle>> loadDailyPuzzles() async => [
  for (final item in jsonDecode(await rootBundle.loadString('assets/daily-puzzles.json')) as List)
    DailyPuzzle(item['id'] as String, item['fen'] as String, item['solution'] as String),
];

/// O lance do dia (CLB-08): um mate em 1, com um minuto no relógio.
class DailyScreen extends StatelessWidget {
  const DailyScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final today = localDateOf(AppScope.read(context).now());
    return ScreenFrame(
      child: Loader<List<DailyPuzzle>>(
        load: loadDailyPuzzles,
        onRetry: () {},
        builder: (context, list) => _Daily(dailyPuzzleOf(list, today)),
      ),
    );
  }
}

class _Daily extends StatefulWidget {
  const _Daily(this.puzzle);
  final DailyPuzzle puzzle;

  @override
  State<_Daily> createState() => _DailyState();
}

class _DailyState extends State<_Daily> {
  final _typed = TextEditingController();
  final _watch = Stopwatch()..start();
  Timer? _tick;
  Position? _solved;
  String? _move;
  int _seconds = 0;
  var _wrong = false;

  @override
  void initState() {
    super.initState();
    _tick = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted && _solved == null) setState(() {});
    });
  }

  @override
  void dispose() {
    _tick?.cancel();
    _typed.dispose();
    super.dispose();
  }

  void _attempt(String uci) {
    final position = Position.tryFen(widget.puzzle.fen);
    if (position == null || _solved != null) return;
    final played = position.play(uci);
    if (played == null || !played.move.mate) {
      setState(() => _wrong = true);
      return;
    }
    playSound(GameSound.vitoria);
    setState(() {
      _solved = played.position;
      _move = uci;
      _seconds = _watch.elapsed.inSeconds;
    });
    unawaited(
      AppScope.read(context).record(EventKinds.dailySolved, {'puzzleId': widget.puzzle.id, 'seconds': _seconds}),
    );
  }

  @override
  Widget build(BuildContext context) {
    final start = Position.tryFen(widget.puzzle.fen)!;
    final position = _solved ?? start;
    final done = _solved != null;
    final spent = done ? _seconds : _watch.elapsed.inSeconds;
    final left = (60 - spent).clamp(0, 60);
    return PawnlyPage(
      bleed: const {2},
      children: [
        AppHeader(
          leading: const IcoSquare('clock'),
          title: T.dailyTitle,
          subtitle: start.whiteToMove ? T.dailyWhite : T.dailyBlack,
          trailing: IconBtn('x', label: T.closeLesson, onPressed: () => Navigator.of(context).pop()),
        ),
        GlassCard(
          child: Text(
            '${left ~/ 60}:${(left % 60).toString().padLeft(2, '0')}',
            key: const ValueKey('daily-clock'),
            textAlign: TextAlign.center,
            style: ts(context, size: 2.4, weight: FontWeight.w800).copyWith(fontFamily: 'Bricolage Grotesque'),
          ),
        ),
        BoardFrame(
          child: ChessBoard(
            pieces: position.pieces,
            orientation: start.turn,
            movable: done ? null : (start.whiteToMove ? 'w' : 'b'),
            dests: done ? const {} : start.legalDests(),
            lastMove: _move,
            quiet: done,
            isPromotion: start.isPromotion,
            onMove: _attempt,
            label: T.dailyBoard,
          ),
        ),
        PipSay(
          done ? T.dailySolved(_seconds) : (_wrong ? T.dailyWrong : (left > 0 ? T.dailyGo : T.dailyLate)),
          key: const ValueKey('daily-pip'),
          mood: _wrong && !done ? PipMood.pensando : PipMood.feliz,
          tone: done ? SayTone.ok : SayTone.plain,
        ),
        Row(
          children: [
            Expanded(
              child: Field(
                key: const ValueKey('typed-move'),
                controller: _typed,
                label: T.typeMove,
                hint: T.typeMoveHint,
                onSubmitted: (_) => _attempt(parseTypedMove(_typed.text, start) ?? ''),
                enabled: !done,
              ),
            ),
            SizedBox(width: context.em * .7),
            PButton(T.playTyped, arrow: true, onPressed: done ? null : () => _attempt(parseTypedMove(_typed.text, start) ?? '')),
          ],
        ),
      ],
    );
  }
}
