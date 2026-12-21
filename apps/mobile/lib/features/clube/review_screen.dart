import 'dart:async';

import 'package:flutter/material.dart';

import '../../api/models.dart';
import '../../app.dart';
import '../../board/board.dart';
import '../../data/events.dart';
import '../../l10n/texts.dart';
import '../../pip/pip.dart';
import '../../rules/notation.dart';
import '../../rules/position.dart';
import '../../ui/kit.dart';
import '../../ui/theme.dart';

/// A revisão dos erros (CLB-09): as posições que venceram, uma de cada vez.
class ReviewScreen extends StatelessWidget {
  const ReviewScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final due = AppScope.of(context).reviewDue;
    return ScreenFrame(
      child: due.isEmpty
          ? PawnlyPage(
              children: [
                const PipSay(T.reviewEmpty, mood: PipMood.sono),
                PButton(T.backHome, icon: 'home', ghost: true, onPressed: () => goToTab(context, AppTab.inicio)),
              ],
            )
          : _Review(key: ValueKey('${due.first.key} ${due.first.due}'), item: due.first, left: due.length),
    );
  }
}

class _Review extends StatefulWidget {
  const _Review({super.key, required this.item, required this.left});
  final ReviewItem item;
  final int left;

  @override
  State<_Review> createState() => _ReviewState();
}

class _ReviewState extends State<_Review> {
  final _typed = TextEditingController();
  Position? _solved;
  String? _move;
  var _missed = false;

  @override
  void dispose() {
    _typed.dispose();
    super.dispose();
  }

  void _attempt(String uci) {
    final position = Position.tryFen(widget.item.fen);
    if (position == null || _solved != null) return;
    final played = position.play(uci);
    if (played == null || !widget.item.expected.contains(uci)) {
      setState(() => _missed = true);
      return;
    }
    setState(() {
      _solved = played.position;
      _move = uci;
    });
  }

  @override
  Widget build(BuildContext context) {
    final start = Position.tryFen(widget.item.fen)!;
    final position = _solved ?? start;
    final done = _solved != null;
    return PawnlyPage(
      bleed: const {1},
      children: [
        AppHeader(
          leading: const IcoSquare('sync'),
          title: T.reviewTitle,
          subtitle: T.reviewLeft(widget.left),
          trailing: IconBtn('x', label: T.closeLesson, onPressed: () => Navigator.of(context).pop()),
        ),
        BoardFrame(
          child: ChessBoard(
            pieces: position.pieces,
            orientation: start.turn,
            movable: done ? null : (start.whiteToMove ? 'w' : 'b'),
            dests: done ? const {} : start.legalDests(),
            lastMove: _move,
            arrow: _missed && !done ? widget.item.expected.first.substring(0, 4) : null,
            isPromotion: start.isPromotion,
            onMove: _attempt,
            label: T.reviewBoard,
          ),
        ),
        PipSay(
          done ? (_missed ? T.reviewAgain : T.reviewClean) : (_missed ? T.reviewArrow : T.reviewAsk),
          mood: _missed && !done ? PipMood.pensando : PipMood.feliz,
          tone: done ? SayTone.ok : SayTone.plain,
        ),
        if (done)
          PButton(
            T.reviewNext,
            key: const ValueKey('review-next'),
            arrow: true,
            onPressed: () => unawaited(
              AppScope.read(context).record(EventKinds.reviewSolved, {'key': widget.item.key, 'clean': !_missed}),
            ),
          )
        else
          Row(
            children: [
              Expanded(
                child: Field(
                  key: const ValueKey('typed-move'),
                  controller: _typed,
                  label: T.typeMove,
                  hint: T.typeMoveHint,
                  onSubmitted: (_) => _attempt(parseTypedMove(_typed.text, start) ?? ''),
                  enabled: true,
                ),
              ),
              SizedBox(width: context.em * .7),
              PButton(T.playTyped, arrow: true, onPressed: () => _attempt(parseTypedMove(_typed.text, start) ?? '')),
            ],
          ),
      ],
    );
  }
}
