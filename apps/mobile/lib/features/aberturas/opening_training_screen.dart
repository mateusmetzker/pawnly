import 'dart:async';

import 'package:flutter/material.dart';

import '../../api/models.dart';
import '../../app.dart';
import '../../board/board.dart';
import '../../data/events.dart';
import '../../l10n/texts.dart';
import '../../pip/pip.dart';
import '../../rules/notation.dart';
import '../../rules/opening_line.dart';
import '../../ui/kit.dart';
import '../../ui/sound.dart';
import '../../ui/theme.dart';
import 'opening_lesson.dart';
import 'openings_screen.dart';

/// Tempo até a CPU jogar o lance da variação.
const Duration kOpeningCpuDelay = Duration(milliseconds: 600);

/// O treino de uma abertura: a CPU sorteia a variação e joga os lances dela (OPN-02 a OPN-10).
class OpeningTrainingScreen extends StatelessWidget {
  const OpeningTrainingScreen({super.key, required this.openingId, this.variationId});

  final String openingId;

  /// A aula desta variação (o nome tocado na partida); sem ela, a CPU sorteia.
  final String? variationId;

  @override
  Widget build(BuildContext context) {
    final state = AppScope.read(context);
    return ScreenFrame(
      child: Loader<Opening>(
        load: () => state.content.opening(openingId),
        onRetry: state.content.forget,
        builder: (context, opening) => _Training(opening: opening, variationId: variationId),
      ),
    );
  }
}

class _Training extends StatefulWidget {
  const _Training({required this.opening, this.variationId});

  final Opening opening;
  final String? variationId;

  @override
  State<_Training> createState() => _TrainingState();
}

class _TrainingState extends State<_Training> {
  TrainingState? _state;

  /// A variação foi escolhida pela pessoa (OPN-10), não sorteada.
  bool _chosen = false;
  bool _choosing = false;

  /// A variação cuja aula está na tela, antes do treino.
  OpeningVariation? _lesson;

  /// A variação do treino anterior: a CPU não a repete (OPN-02).
  String? _lastId;
  Timer? _timer;

  Opening get opening => widget.opening;

  @override
  void initState() {
    super.initState();
    final state = AppScope.read(context);
    // O último treino conhecido: o da fila do aparelho, se houver, senão o do servidor.
    _lastId = state.snapshot?.openingItems[opening.id]?.last;
    for (final event in state.pendingEvents) {
      if (event.kind == EventKinds.openingTrainingStarted && event.payload['openingId'] == opening.id) {
        _lastId = event.payload['variationId'] as String;
      }
    }
    // A primeira tela é a aula: a da variação pedida ou a sorteada.
    final asked = opening.variations.where((item) => item.id == widget.variationId).firstOrNull;
    _lesson = asked ?? pickVariation(opening.variations, _lastId, state.random.nextDouble);
    _chosen = asked != null;
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  void _startRandom() {
    final variation = pickVariation(opening.variations, _lastId, AppScope.read(context).random.nextDouble);
    if (variation != null) _start(variation, chosen: false);
  }

  /// A aula não grava nada: o treino só conta quando começa.
  void _teach(OpeningVariation variation) {
    _timer?.cancel();
    setState(() {
      _state = null;
      _lesson = variation;
      _chosen = true;
      _choosing = false;
    });
  }

  void _start(OpeningVariation variation, {required bool chosen}) {
    _timer?.cancel();
    setState(() {
      _state = TrainingState.start(variation, opening.color);
      _lesson = null;
      _chosen = chosen;
      _choosing = false;
      _lastId = variation.id;
    });
    playSound(GameSound.inicio);
    unawaited(
      AppScope.read(context).record(EventKinds.openingTrainingStarted, {
        'openingId': opening.id,
        'variationId': variation.id,
        'chosen': chosen,
      }),
    );
    _afterChange();
  }

  /// Depois de cada mudança: agenda o lance da CPU, ou grava a linha concluída.
  void _afterChange() {
    final state = _state;
    if (state == null) return;
    if (state.status == TrainingStatus.cpuTurn) {
      _timer?.cancel();
      _timer = Timer(kOpeningCpuDelay, () {
        if (!mounted) return;
        setState(() => _state = trainingReduce(_state!, const TrainingCpu()));
        _afterChange();
      });
    } else if (state.completed) {
      // OPN-08: a variação conta como vista e o dia conta como ativo.
      playSound(GameSound.vitoria);
      unawaited(
        AppScope.read(context).record(EventKinds.openingLineCompleted, {
          'openingId': opening.id,
          'variationId': state.variation.id,
        }),
      );
    }
  }

  void _act(TrainingAction action) {
    final state = _state;
    if (state == null) return;
    final next = trainingReduce(state, action);
    if (identical(next, state)) return;
    setState(() => _state = next);
    _afterChange();
  }

  void _attempt(String uci) {
    final state = _state;
    if (state == null || state.status != TrainingStatus.yourTurn) return;
    // Lance ilegal: a peça volta e nada muda (N1).
    if (state.position.play(uci) == null) return;
    _act(TrainingMove(uci));
  }

  String _numbered(int ply, String san) => '${ply ~/ 2 + 1}.${ply.isOdd ? '..' : ''} ${sanPtBr(san)}';

  @override
  Widget build(BuildContext context) {
    final state = _state;
    final seen = seenVariations(context, opening.id).where((id) => opening.variations.any((item) => item.id == id));
    final header = AppHeader(
      leading: const IcoSquare('book', tone: IcoTone.ink),
      title: opening.name,
      subtitle: T.youPlay(T.colorNames[opening.color] ?? opening.color),
      trailing: Pill(
        T.variationsSeen(seen.length, opening.variations.length),
        key: const ValueKey('opening-seen'),
        icon: 'shuffle',
      ),
    );
    final lesson = _lesson;
    final current = lesson ?? state?.variation;
    if (current == null) return PawnlyPage(children: [header, const Loading()]);
    if (_choosing) return PawnlyPage(children: [header, ..._variationList(context, current, seen.toSet())]);
    if (lesson != null) {
      return OpeningLesson(
        key: ValueKey('lesson-${lesson.id}'),
        header: header,
        opening: opening,
        variation: lesson,
        onTrain: () => _start(lesson, chosen: _chosen),
        onChoose: () => setState(() => _choosing = true),
      );
    }
    if (state == null) return PawnlyPage(children: [header, const Loading()]);
    if (state.status == TrainingStatus.done) return PawnlyPage(children: [header, ..._summary(context, state)]);
    final variation = state.variation;
    final played = state.played;
    final lastPlayed = played.isEmpty ? null : played.last;
    // De quem foi o último lance jogado: o da pessoa mostra a ideia dele; o da CPU, o porquê.
    final lastByHuman = played.isNotEmpty && ((played.length - 1).isEven == (opening.color == 'white'));
    final yourLast = lastByHuman ? lastPlayed : (played.length >= 2 ? played[played.length - 2] : null);
    final cpuLast = lastByHuman ? (played.length >= 2 ? played[played.length - 2] : null) : lastPlayed;
    final book = state.book;
    return PawnlyPage(
      bleed: const {2},
      children: [
        header,
        PipSay(
          _chosen ? T.variationChosen(variation.name, variation.tip) : T.variationDrawn(variation.name, variation.tip),
          key: const ValueKey('opening-pip'),
          mood: PipMood.pensando,
        ),
        BoardFrame(
          child: ChessBoard(
            key: ValueKey('opening-board-${variation.id}'),
            pieces: state.position.pieces,
            orientation: opening.color,
            movable: state.status == TrainingStatus.yourTurn ? (opening.color == 'white' ? 'w' : 'b') : null,
            dests: state.status == TrainingStatus.yourTurn ? state.position.legalDests() : const {},
            lastMove: state.lastMove,
            isPromotion: state.position.isPromotion,
            onMove: _attempt,
            label: T.openingBoard(opening.name),
          ),
        ),
        MoveList([for (final move in played) sanPtBr(move.san)]),
        if (state.status == TrainingStatus.offBook && book != null)
          // OPN-05: avisa que o lance sai do livro, mostra o lance do livro com o porquê e oferece as duas saídas.
          GlassCard(
            key: const ValueKey('off-book'),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Semantics(
                  liveRegion: true,
                  child: Text.rich(
                    TextSpan(
                      children: [
                        TextSpan(text: '${T.offBookTitle} ', style: ts(context, size: .92, weight: FontWeight.w500)),
                        TextSpan(
                          text: T.offBookMove(_numbered(state.ply, book.san), book.why),
                          style: ts(context, size: .92, color: context.tk.ink3),
                        ),
                      ],
                    ),
                  ),
                ),
                SizedBox(height: context.em * .6),
                ButtonRow(
                  children: [
                    PButton(T.undo, icon: 'undo', ghost: true, onPressed: () => _act(const TrainingUndo())),
                    PButton(T.continueAnyway, ghost: true, onPressed: () => _act(const TrainingLeave())),
                  ],
                ),
              ],
            ),
          )
        else ...[
          if (yourLast != null)
            // OPN-04: a ideia do lance do livro que a pessoa jogou, do mesmo nó do conteúdo.
            GlassCard(
              key: const ValueKey('your-move'),
              child: Text.rich(
                TextSpan(
                  children: [
                    TextSpan(text: '${T.yourMove(sanPtBr(yourLast.san))} ', style: ts(context, size: .92, weight: FontWeight.w500)),
                    TextSpan(text: yourLast.why, style: ts(context, size: .92, color: context.tk.ink3)),
                  ],
                ),
              ),
            ),
          if (cpuLast != null)
            // OPN-06: por que o lance da CPU pertence à variação.
            GlassCard(
              key: const ValueKey('cpu-move'),
              night: true,
              child: Builder(
                builder: (context) => Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        const Pill(T.cpu, icon: 'cpu', accent: true),
                        SizedBox(width: context.em * .7),
                        Expanded(
                          child: Text(
                            T.cpuPlayed(sanPtBr(cpuLast.san), variation.name),
                            style: ts(context, weight: FontWeight.w500),
                          ),
                        ),
                      ],
                    ),
                    SizedBox(height: context.em * .4),
                    Text(cpuLast.why, style: ts(context, size: .92, color: context.tk.onNight2)),
                  ],
                ),
              ),
            ),
          if (played.isEmpty)
            FeedbackBar(
              state.status == TrainingStatus.cpuTurn ? T.cpuThinking : T.yourTurnOpening,
              icon: state.status == TrainingStatus.cpuTurn ? 'cpu' : 'tap',
            ),
        ],
        ButtonRow(
          children: [
            PButton(T.trainAnother, key: const ValueKey('train-another'), icon: 'shuffle', onPressed: _startRandom),
          ],
        ),
        PButton(
          T.chooseVariation,
          key: const ValueKey('choose-variation'),
          icon: 'list',
          ghost: true,
          onPressed: () => setState(() => _choosing = true),
        ),
      ],
    );
  }

  /// OPN-10: a pessoa escolhe a variação em vez do sorteio.
  List<Widget> _variationList(BuildContext context, OpeningVariation current, Set<String> seen) => [
    const SectionHeader(T.variationsTitle, icon: 'book'),
    for (final (index, variation) in opening.variations.indexed)
      ListRow(
        key: ValueKey('variation-${variation.id}'),
        number: '${index + 1}',
        title: variation.name,
        detail: variation.id == current.id
            ? T.variationCurrent
            : (seen.contains(variation.id) ? T.variationSeen : T.variationNew),
        state: variation.id == current.id
            ? RowState.current
            : (seen.contains(variation.id) ? RowState.done : RowState.plain),
        onTap: () => _teach(variation),
      ),
    PButton(T.cancel, ghost: true, onPressed: () => setState(() => _choosing = false)),
  ];

  /// OPN-07: o resumo com os lances, as ideias principais e os dois botões.
  List<Widget> _summary(BuildContext context, TrainingState state) {
    final variation = state.variation;
    final em = context.em;
    return [
      Semantics(
        header: true,
        child: Text(
          state.completed ? T.lineDoneTitle : T.lineLeftTitle,
          style: ts(context, size: 1.2, weight: FontWeight.w500),
        ),
      ),
      PipSay(
        state.completed ? T.lineDonePip(variation.name) : T.lineLeftPip,
        key: ValueKey(state.completed ? 'line-done' : 'line-left'),
        mood: state.completed ? PipMood.feliz : PipMood.pensando,
        tone: state.completed ? SayTone.ok : SayTone.plain,
      ),
      GlassCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            CardTitle(T.lineMoves, icon: 'list', detail: variation.name),
            SizedBox(height: em * .5),
            MoveList([for (final move in state.played) sanPtBr(move.san)]),
          ],
        ),
      ),
      GlassCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const CardTitle(T.keyIdeas, icon: 'bulb'),
            for (final idea in variation.keyIdeas) ...[
              SizedBox(height: em * .45),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: em * 1.3,
                    height: em * 1.3,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(color: context.tk.soot, shape: BoxShape.circle),
                    child: PIcon('check', size: em * .8, color: context.tk.onSoot, strokeWidth: 2.2),
                  ),
                  SizedBox(width: em * .6),
                  Expanded(child: Text(idea, style: ts(context, size: .92))),
                ],
              ),
            ],
          ],
        ),
      ),
      PButton(
        T.repeatVariation,
        key: const ValueKey('repeat-variation'),
        icon: 'undo',
        ghost: true,
        onPressed: () => _start(variation, chosen: true),
      ),
      PButton(T.trainAnother, key: const ValueKey('train-another'), icon: 'shuffle', onPressed: _startRandom),
      PButton(T.backToOpenings, ghost: true, onPressed: () => Navigator.of(context).pop()),
    ];
  }
}
