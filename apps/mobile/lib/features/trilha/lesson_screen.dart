import 'dart:async';

import 'package:flutter/material.dart';

import '../../api/models.dart';
import '../../aula/controlador.dart';
import '../../aula/meios.dart';
import '../../aula/narracao.dart';
import '../../aula/palco.dart';
import '../../aula/roteiro.dart';
import '../../app.dart';
import '../../board/board.dart';
import '../../data/events.dart';
import '../../rules/consequence.dart';
import '../../l10n/texts.dart';
import '../../pip/pip.dart';
import '../../rules/lesson_rule.dart';
import '../../rules/notation.dart';
import '../../rules/position.dart';
import '../../ui/kit.dart';
import '../../ui/sound.dart';
import '../../ui/theme.dart';
import '../inicio/streak_card.dart';

/// Uma lição: o tabuleiro, a instrução do passo, o contador e as respostas do Pip (LES-02 a LES-07).
class LessonScreen extends StatelessWidget {
  const LessonScreen({super.key, required this.lessonId});

  final String lessonId;

  @override
  Widget build(BuildContext context) {
    final state = AppScope.read(context);
    return ScreenFrame(
      child: Loader<(Lesson, TrailView)>(
        load: () async => (await state.content.lesson(lessonId), await state.content.trail()),
        onRetry: state.content.forget,
        builder: (context, loaded) => _LessonRun(key: ValueKey(lessonId), lesson: loaded.$1, trail: loaded.$2),
      ),
    );
  }
}

enum _Phase { playing, advancing, done }

class _LessonRun extends StatefulWidget {
  const _LessonRun({super.key, required this.lesson, required this.trail});

  final Lesson lesson;
  final TrailView trail;

  @override
  State<_LessonRun> createState() => _LessonRunState();
}

class _LessonRunState extends State<_LessonRun> {
  final _typed = TextEditingController();
  late int _index;
  _Phase _phase = _Phase.playing;

  /// A posição depois do lance certo; `null` mostra a posição do passo.
  Position? _played;
  String? _lastMove;

  /// A casa de destino que a dica aponta.
  String? _target;

  /// A frase do Pip: o acerto (feliz) ou a dica (pensando).
  ({String text, bool ok})? _feedback;
  Timer? _timer;

  /// Os passos em que já houve erro nesta visita: a revisão guarda o primeiro (CLB-09).
  final _missed = <int>{};

  /// O lance errado sendo mostrado no tabuleiro, com a resposta do adversário (CLB-06).
  ({Position position, String lastMove, String said})? _preview;
  final _previewTimers = <Timer>[];

  void _stopPreview() {
    for (final timer in _previewTimers) {
      timer.cancel();
    }
    _previewTimers.clear();
    _preview = null;
  }

  void _showCost(Position position, String uci) {
    final cost = costOf(position, uci);
    if (cost == null) return;
    final reply = cost.reply.move;
    final said = switch (cost.kind) {
      CostKind.mate => T.costMate(reply.to),
      CostKind.captured => T.costCaptured(reply.captured!, reply.to),
      CostKind.loses => T.costLoses(reply.captured!, reply.to),
    };
    _stopPreview();
    _preview = (position: cost.after, lastMove: cost.playedUci, said: said);
    _previewTimers
      ..add(
        Timer(const Duration(milliseconds: 700), () {
          if (mounted) setState(() => _preview = (position: cost.reply.position, lastMove: reply.uci, said: said));
        }),
      )
      ..add(
        Timer(const Duration(milliseconds: 2200), () {
          if (mounted) setState(() => _preview = null);
        }),
      );
  }

  void _previous() => setState(() {
    _stopPreview();
    _index -= 1;
    _target = null;
    _feedback = null;
    _typed.clear();
    _abrirPasso();
  });

  /// Os níveis da trilha já fechados ao abrir a lição, para comemorar o que fechar agora (MAS-06).
  late final Set<String> _levelsDoneBefore;
  String? _completedEventId;

  late final ControladorDaAula _aula;

  Lesson get lesson => widget.lesson;
  LessonStep get _step => lesson.steps[_index];

  @override
  void initState() {
    super.initState();
    final state = AppScope.read(context);
    final item = state.lessonItems(widget.trail)[lesson.id];
    // LES-07: reabrir a lição retoma no passo guardado.
    _index = resumeStep(lesson.steps.length, item == null || item.done ? 0 : item.step);
    _levelsDoneBefore = {
      for (final level in state.snapshot?.lessonLevels ?? const <TrailLevelProgress>[])
        if (level.complete) level.id,
    };
    _aula = ControladorDaAula(
      aulaMeios,
      mudo: state.prefs.getBool(_chaveMudo) ?? false,
      aoMudar: (mudo) => unawaited(state.prefs.setBool(_chaveMudo, mudo)),
    );
    _abrirPasso();
  }

  static const _chaveMudo = 'pawnly.aula.muda';

  /// Ao chegar num passo o Pip explica, demonstra e passa a vez.
  void _abrirPasso() {
    final aula = _step.aula;
    if (aula != null) _aula.depois(aula.abertura);
  }

  @override
  void dispose() {
    _aula.dispose();
    _timer?.cancel();
    _stopPreview();
    _typed.dispose();
    super.dispose();
  }

  void _attempt(String uci) {
    if (_phase != _Phase.playing || _preview != null) return;
    final position = Position.tryFen(_step.fen);
    if (position == null) return;
    final played = position.play(uci);
    // LES-04: lance diferente do esperado, legal ou não, devolve a peça e mostra a dica.
    if (played == null || checkStepMove(_step.expected, played.move.uci) == StepVerdict.other) {
      _comentar(_step.aula?.dica);
      setState(() {
        _missed.add(_index);
        _feedback = (text: _step.aula?.dica.texto ?? _step.hint, ok: false);
        _showCost(position, uci);
      });
      return;
    }
    if (_missed.remove(_index)) {
      unawaited(
        AppScope.read(context).record(EventKinds.mistakeMade, {
          'source': 'lesson',
          'refId': lesson.id,
          'step': _index,
          'fen': _step.fen,
          'expected': _step.expected,
        }),
      );
    }
    _comentar(_step.aula?.acerto);
    _typed.clear();
    final isLast = _index == lesson.steps.length - 1;
    if (isLast) playSound(GameSound.vitoria);
    setState(() {
      _phase = _Phase.advancing;
      _played = played.position;
      _lastMove = played.move.uci;
      _target = null;
      _feedback = (text: _step.aula?.acerto.texto ?? _step.success, ok: true);
    });
    unawaited(_save(isLast));
  }

  /// Grava o passo (e a conclusão, no último) no aparelho e só então avança (N2, LES-03, LES-05).
  Future<void> _save(bool isLast) async {
    final state = AppScope.read(context);
    final waited = Future<void>.delayed(kStepAdvance);
    await state.record(EventKinds.lessonStepDone, {'lessonId': lesson.id, 'step': _index});
    String? completed;
    if (isLast) completed = (await state.record(EventKinds.lessonCompleted, {'lessonId': lesson.id})).id;
    await waited;
    if (!mounted) return;
    setState(() {
      if (isLast) {
        _phase = _Phase.done;
        _completedEventId = completed;
      } else {
        _index += 1;
        _phase = _Phase.playing;
        _played = null;
        _lastMove = null;
        _feedback = null;
      }
    });
    if (!isLast) _abrirPasso();
  }

  void _comentar(Fala? fala) {
    if (fala != null) _aula.dizer([fala]);
  }

  void _submitTyped() {
    if (_phase != _Phase.playing) return;
    final position = Position.tryFen(_step.fen);
    if (position == null) return;
    final uci = parseTypedMove(_typed.text, position);
    if (uci == null) {
      setState(() => _feedback = (text: T.unreadableMove, ok: false));
      return;
    }
    _attempt(uci);
  }

  void _hint() => setState(() {
    _comentar(_step.aula?.dica);
    _target = _step.expected.first.substring(2, 4);
    _feedback = (text: _step.aula?.dica.texto ?? _step.hint, ok: false);
  });

  void _redo() => setState(() {
    _stopPreview();
    _target = null;
    _feedback = null;
    _typed.clear();
  });

  @override
  Widget build(BuildContext context) {
    if (_phase == _Phase.done) return _done(context);
    final preview = _preview;
    final position = preview?.position ?? _played ?? Position.tryFen(_step.fen);
    if (position == null) return PawnlyPage(children: [LoadError(onRetry: () => Navigator.of(context).pop())]);
    final total = lesson.steps.length;
    final playing = _phase == _Phase.playing;
    final feedback = _feedback;
    final doneSteps = _index + (playing ? 0 : 1);
    return PawnlyPage(
      bleed: const {2},

      children: [
        AppHeader(
          leading: IcoSquare(lesson.icon, tone: IcoTone.ink),
          title: lesson.title,
          subtitle: T.stepOf(_index + 1, total),
          trailing: IconBtn('x', label: T.closeLesson, onPressed: () => Navigator.of(context).pop()),
        ),
        ProgressBar(value: doneSteps / total, label: T.stepsDone),
        BoardFrame(
          child: Stack(
            children: [
              ChessBoard(
            key: ValueKey('lesson-board-$_index'),
            pieces: position.pieces,
            orientation: Position.tryFen(_step.fen)?.turn ?? 'white',
            movable: playing && preview == null ? (position.whiteToMove ? 'w' : 'b') : null,
            dests: playing && preview == null ? position.legalDests() : const {},
            lastMove: preview?.lastMove ?? _lastMove,
            quiet: !playing && _index == total - 1,
            target: _target,
            isPromotion: position.isPromotion,
            onMove: _attempt,
            label: T.lessonBoard(lesson.title, _index + 1),
              ),
              if (_step.aula != null && playing && preview == null)
                Positioned.fill(
                  child: PalcoDaAula(
                    aula: _aula,
                    pieces: position.pieces,
                    orientation: Position.tryFen(_step.fen)?.turn ?? 'white',
                  ),
                ),
            ],
          ),
        ),
        GlassCard(child: Text(_step.instruction, style: ts(context))),
        if (_step.aula case final aula?) Narracao(aula: _aula, passo: aula),
        if (preview != null) FeedbackBar(preview.said, icon: 'bolt'),
        if (feedback != null)
          PipSay(
            feedback.text,
            key: ValueKey('lesson-pip-${feedback.ok ? 'ok' : 'hint'}'),
            mood: feedback.ok ? PipMood.feliz : PipMood.pensando,
            tone: feedback.ok ? SayTone.ok : SayTone.plain,
          ),
        Row(
          children: [
            Expanded(
              child: Field(
                key: const ValueKey('typed-move'),
                controller: _typed,
                label: T.typeMove,
                hint: T.typeMoveHint,
                onSubmitted: (_) => _submitTyped(),
                enabled: playing,
              ),
            ),
            SizedBox(width: context.em * .7),
            PButton(T.playTyped, arrow: true, onPressed: playing ? _submitTyped : null),
          ],
        ),
        ButtonRow(
          children: [
            PButton(T.hint, icon: 'bulb', ghost: true, onPressed: playing ? _hint : null),
            PButton(T.previousStep, ghost: true, compact: true, onPressed: playing && _index > 0 ? _previous : null),
            PButton(T.redo, icon: 'undo', ghost: true, onPressed: playing ? _redo : null),
          ],
        ),
      ],
    );
  }

  Widget _done(BuildContext context) {
    final state = AppScope.of(context);
    final snapshot = state.snapshot;
    final waiting = _completedEventId != null && state.isPending(_completedEventId!);
    final items = state.lessonItems(widget.trail);
    final lessons = widget.trail.lessons;
    final nextIndex = lessons.indexWhere((item) => items[item.id]?.state == 'available');
    final next = nextIndex < 0 ? null : lessons[nextIndex];
    final closed = [
      for (final level in snapshot?.lessonLevels ?? const <TrailLevelProgress>[])
        if (level.complete && !_levelsDoneBefore.contains(level.id)) level.id,
    ];
    return PawnlyPage(
      children: [
        AppHeader(
          leading: const IcoSquare('check'),
          title: T.lessonDoneTitle,
          subtitle: lesson.title,
          trailing: IconBtn('x', label: T.closeLesson, onPressed: () => Navigator.of(context).pop()),
        ),
        if (closed.isNotEmpty && !waiting)
          PipSay(
            T.trailLevelDonePip(T.trailLevelNames[closed.first] ?? closed.first),
            key: const ValueKey('lesson-celebration'),
            mood: PipMood.vitoria,
            tone: SayTone.ok,
          )
        else
          const PipSay(T.lessonDonePip, key: ValueKey('lesson-done-pip'), mood: PipMood.feliz, tone: SayTone.ok),
        if (waiting) const FeedbackBar(T.savedOnDevice, icon: 'wifioff'),
        if (snapshot != null) StreakCard(snapshot: snapshot),
        if (next != null)
          PButton(
            T.nextLesson(next.title),
            key: const ValueKey('next-lesson'),
            arrow: true,
            onPressed: () => Navigator.of(context).pushReplacement<void, void>(
              MaterialPageRoute(builder: (_) => LessonScreen(lessonId: next.id)),
            ),
          ),
        PButton(T.backToTrail, icon: 'trail', ghost: true, onPressed: () => goToTab(context, AppTab.trilha)),
      ],
    );
  }
}
