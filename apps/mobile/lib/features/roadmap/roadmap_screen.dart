import 'package:flutter/material.dart';

import '../../api/models.dart';
import '../../app.dart';
import '../../data/app_state.dart';
import '../../data/events.dart';
import '../../l10n/texts.dart';
import '../../rules/roadmap.dart';
import '../../ui/kit.dart';
import '../../theme/tokens.dart';
import '../../ui/theme.dart';
import '../aberturas/openings_screen.dart';
import '../partida/game_screen.dart';
import '../puzzles/puzzle_screen.dart';

RoadmapCounts _countsOf(Snapshot? snapshot) => snapshot == null
    ? kNoCounts
    : (
        lessons: snapshot.lessonsDone,
        puzzles: snapshot.puzzlesSolved,
        puzzleRating: snapshot.puzzleRating,
        openings: snapshot.openingsSeen,
        gameWins: snapshot.gamesWon,
      );

({int current, List<PhaseProgress> phases}) _progressOf(AppState state, Roadmap roadmap) {
  final marks = state.roadmapMarks;
  return roadmapProgress(roadmap, _countsOf(state.snapshot), marks.goals, marks.rating);
}

/// A entrada do roteiro no Início e no Progresso (RGM-07), com a fase em que a pessoa está.
class RoadmapRow extends StatelessWidget {
  const RoadmapRow({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    return FutureBuilder<Roadmap>(
      future: state.content.roadmap(),
      builder: (context, loaded) {
        final roadmap = loaded.data;
        var detail = T.roadmapOpen;
        if (roadmap != null) {
          final current = _progressOf(state, roadmap).current;
          detail = T.roadmapPhase(current + 1, roadmap.phases.length, roadmap.phases[current].title);
        }
        return ActionRow(
          icon: 'trophy',
          title: T.roadmapTitle,
          detail: detail,
          onTap: () => openScreen(context, const RoadmapScreen()),
        );
      },
    );
  }
}

/// O roteiro do zero a Grande Mestre (RGM-02 a RGM-08).
class RoadmapScreen extends StatelessWidget {
  const RoadmapScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    return ScreenFrame(
      child: Loader<Roadmap>(
        load: state.content.roadmap,
        onRetry: state.content.forget,
        builder: (context, roadmap) => _Page(roadmap),
      ),
    );
  }
}

class _Page extends StatefulWidget {
  const _Page(this.roadmap);
  final Roadmap roadmap;

  @override
  State<_Page> createState() => _PageState();
}

class _PageState extends State<_Page> {
  /// As fases que a pessoa abriu ou fechou; as outras seguem a regra "só a atual aberta".
  final Map<int, bool> _open = {};
  final _rating = TextEditingController();
  bool _invalid = false;

  @override
  void dispose() {
    _rating.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final value = int.tryParse(_rating.text.trim());
    if (value == null || value < 100 || value > 3000) {
      setState(() => _invalid = true);
      return;
    }
    setState(() => _invalid = false);
    _rating.clear();
    FocusScope.of(context).unfocus();
    await AppScope.read(context).record(EventKinds.roadmapRatingSet, {'rating': value});
  }

  TextStyle _heading(BuildContext context, double size) =>
      ts(context, size: size, weight: FontWeight.w800).copyWith(fontFamily: kDisplayFamily);

  List<Widget> _bullets(BuildContext context, String title, List<String> items) => [
    SizedBox(height: context.em * .9),
    Text(title, style: _heading(context, 1)),
    for (final item in items)
      Padding(padding: EdgeInsets.only(top: context.em * .3), child: Text('•  $item', style: ts(context, size: .9))),
  ];

  void _go(String action) {
    switch (action) {
      case 'licoes':
        goToTab(context, AppTab.trilha);
      case 'quebra-cabecas':
        openScreen(context, const PuzzleScreen());
      case 'aberturas':
        openScreen(context, const OpeningsScreen());
      case 'partida':
        openScreen(context, const GameScreen());
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final roadmap = widget.roadmap;
    final tk = context.tk;
    final em = context.em;
    final progress = _progressOf(state, roadmap);
    final rating = state.roadmapMarks.rating;
    final current = roadmap.phases[progress.current];
    final date = roadmap.checkedAt.split('-').reversed.join('/');
    final muted = ts(context, size: .83, color: tk.ink3);
    return PawnlyPage(
      children: [
        AppHeader(
          leading: const IcoSquare('trophy'),
          title: T.roadmapTitle,
          trailing: IconBtn('x', label: T.closeLesson, onPressed: () => Navigator.of(context).pop()),
        ),
        Text(roadmap.disclaimer, style: ts(context, size: .9)),
        GlassCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const CardTitle(T.roadmapWhere, icon: 'target'),
              SizedBox(height: em * .4),
              Text(
                T.roadmapPhase(progress.current + 1, roadmap.phases.length, current.title),
                key: const ValueKey('roadmap-where'),
                style: _heading(context, 1.2),
              ),
              Text(rating == null ? T.roadmapByGoals : T.roadmapByRating(rating), style: muted),
              SizedBox(height: em * .6),
              Field(
                key: const ValueKey('roadmap-rating'),
                controller: _rating,
                label: T.roadmapRating,
                hint: T.roadmapRating,
                keyboardType: TextInputType.number,
                onSubmitted: (_) => _save(),
              ),
              SizedBox(height: em * .5),
              PButton(T.roadmapSave, key: const ValueKey('roadmap-save'), onPressed: _save),
              if (rating != null) ...[
                SizedBox(height: em * .5),
                PButton(
                  T.roadmapClear,
                  ghost: true,
                  onPressed: () => AppScope.read(context).record(EventKinds.roadmapRatingSet, {'rating': 0}),
                ),
              ],
              if (_invalid) Text(T.roadmapRatingInvalid, style: ts(context, size: .9)),
              SizedBox(height: em * .5),
              Text(roadmap.ratingNote, style: muted),
            ],
          ),
        ),
        for (final (index, phase) in roadmap.phases.indexed)
          _phase(context, index, phase, progress.phases[index], index == progress.current),
        GlassCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(roadmap.gmTitle, style: _heading(context, 1.2)),
              for (final item in roadmap.gmCriteria)
                Padding(padding: EdgeInsets.only(top: em * .4), child: Text('•  $item', style: ts(context, size: .9))),
              SizedBox(height: em * .6),
              Text(roadmap.gmNote, style: ts(context, size: .9)),
              SizedBox(height: em * .6),
              Text(T.roadmapSources, style: _heading(context, 1)),
              for (final source in roadmap.gmSources) ...[
                SizedBox(height: em * .3),
                Text(source.label, style: ts(context, size: .9)),
                SelectableText(source.url, style: muted),
              ],
              SizedBox(height: em * .5),
              Text(T.roadmapChecked(date), style: muted),
            ],
          ),
        ),
      ],
    );
  }

  Widget _phase(BuildContext context, int index, RoadmapPhase phase, PhaseProgress progress, bool isCurrent) {
    final tk = context.tk;
    final em = context.em;
    final open = _open[index] ?? isCurrent;
    final muted = ts(context, size: .83, color: tk.ink3);
    final count = T.roadmapCount(progress.done, progress.total);
    return GlassCard(
      key: ValueKey('roadmap-phase-${phase.id}'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Tappable(
            key: ValueKey('roadmap-toggle-${phase.id}'),
            onTap: () => setState(() => _open[index] = !open),
            child: Container(
              constraints: const BoxConstraints(minHeight: kTap),
              padding: EdgeInsets.all(em * .4),
              decoration: isCurrent
                  ? BoxDecoration(
                      color: tk.lataoW,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: tk.traco, width: 2),
                    )
                  : null,
              child: Row(
                children: [
                  Text('${index + 1}', style: _heading(context, 1.3)),
                  SizedBox(width: em * .8),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(phase.title, style: ts(context, weight: FontWeight.w800, height: 1.2)),
                        Text('${T.roadmapRange(phase.from, phase.to)} · $count', style: muted),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
          if (open) ...[
            SizedBox(height: em * .6),
            ProgressBar(value: progress.total == 0 ? 0 : progress.done / progress.total, label: count),
            SizedBox(height: em * .5),
            Text(phase.summary, style: ts(context, size: .95)),
            SizedBox(height: em * .9),
            Text(T.roadmapGoals, style: _heading(context, 1)),
            for (final item in progress.goals) _goal(context, item),
            ..._bullets(context, T.roadmapStudy, phase.study),
            ..._bullets(context, T.roadmapVolume, [phase.volume]),
            SizedBox(height: em * .9),
            Text(T.roadmapInApp, style: _heading(context, 1)),
            if (phase.inApp.isEmpty) Text(T.roadmapOutOfApp, style: ts(context, size: .9)),
            for (final item in phase.inApp) ...[
              SizedBox(height: em * .5),
              PButton(
                T.roadmapActions[item.action] ?? item.action,
                key: ValueKey('roadmap-go-${phase.id}-${item.action}'),
                ghost: true,
                arrow: true,
                onPressed: () => _go(item.action),
              ),
              Text(item.text, style: muted),
            ],
            ..._bullets(context, T.roadmapOutside, phase.outside),
            ..._bullets(context, T.roadmapBooks, [
              for (final book in phase.books) T.roadmapBook(book.title, book.author),
            ]),
          ],
        ],
      ),
    );
  }

  Widget _goal(BuildContext context, GoalProgress item) {
    final tk = context.tk;
    final em = context.em;
    final measured = item.current != null;
    final target = item.goal.target ?? 0;
    final current = item.current ?? 0;
    return Semantics(
      key: ValueKey('roadmap-goal-${item.goal.id}'),
      checked: item.done,
      enabled: !measured,
      child: InkWell(
        onTap: measured
            ? null
            : () => AppScope.read(
                context,
              ).record(EventKinds.roadmapGoalMarked, {'goalId': item.goal.id, 'done': !item.done}),
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: kTap),
          child: Row(
            children: [
              Container(
                width: em * 1.6,
                height: em * 1.6,
                decoration: BoxDecoration(
                  color: item.done ? tk.lataoW : null,
                  borderRadius: BorderRadius.circular(6),
                  border: Border.all(color: measured ? tk.brd2 : tk.traco, width: 2),
                ),
                child: item.done ? PIcon('check', size: em, color: tk.ink) : null,
              ),
              SizedBox(width: em * .7),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(item.goal.text, style: ts(context, size: .92, height: 1.25)),
                    if (measured)
                      Text(
                        T.roadmapMeasured(current < target ? current : target, target),
                        style: ts(context, size: .8, color: tk.ink3),
                      ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
