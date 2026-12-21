import 'package:flutter/material.dart';

import '../../api/models.dart';
import '../../app.dart';
import '../../l10n/texts.dart';
import '../../pip/pip.dart';
import '../../rules/levels.dart';
import '../../ui/kit.dart';
import '../../ui/theme.dart';
import '../../board/board.dart';
import '../../rules/position.dart';
import '../../theme/tokens.dart';
import '../aberturas/openings_screen.dart';
import '../clube/album_screen.dart';
import '../clube/daily_screen.dart';
import '../clube/review_screen.dart';
import '../partida/game_screen.dart';
import '../puzzles/puzzle_screen.dart';
import '../roadmap/roadmap_screen.dart';
import '../trilha/lesson_screen.dart';
import 'streak_card.dart';

/// A tela inicial: a saudação, o Pip, a sequência e os atalhos das quatro atividades.
class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final snapshot = state.snapshot;
    final now = state.now();
    final email = state.session?.email ?? '';
    return PawnlyPage(
      tab: AppTab.inicio,
      onSelectTab: (tab) => goToTab(context, tab),
      children: [
        AppHeader(
          leading: const Mark(),
          title: T.greeting(now.hour),
          subtitle: T.dateLine(now),
          trailing: Avatar(email.isEmpty ? 'P' : email[0]),
        ),
        if (state.offline) const OfflineNotice(),
        if (snapshot == null)
          LoadError(text: T.noSnapshot, onRetry: state.sync)
        else ...[
          PipSay(
            snapshot.activeToday
                ? T.homePipActiveToday
                : (snapshot.isEmpty ? T.homePipWelcome : T.homePipComeBack),
          ),
          StreakCard(snapshot: snapshot, showGoal: true),
          Loader<TrailView>(
            load: state.content.trail,
            onRetry: state.content.forget,
            builder: (context, trail) => _Actions(trail: trail, snapshot: snapshot),
          ),
        ],
      ],
    );
  }
}

class _Actions extends StatelessWidget {
  const _Actions({required this.trail, required this.snapshot});

  final TrailView trail;
  final Snapshot snapshot;

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final em = context.em;
    final gap = SizedBox(height: em * .85);
    final lessons = trail.lessons;
    final items = state.lessonItems(trail);
    final nextIndex = lessons.indexWhere((lesson) => items[lesson.id]?.state == 'available');
    final next = nextIndex < 0 ? null : lessons[nextIndex];
    final nextItem = next == null ? null : items[next.id];
    // O nível da trilha em que a pessoa está: o da próxima lição, ou o último com lições.
    final current = trail.levels.lastWhere(
      (level) => next != null ? level.lessons.any((lesson) => lesson.id == next.id) : level.lessons.isNotEmpty,
      orElse: () => trail.levels.first,
    );
    final doneInLevel = current.lessons.where((lesson) => items[lesson.id]?.done ?? false).length;
    final game = state.localGame;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (next != null && nextItem != null)
          _Focus(
            key: const ValueKey('home-lesson'),
            lessonId: next.id,
            step: nextItem.step,
            icon: next.icon,
            title: nextItem.step > 0 ? T.continueLesson(nextIndex + 1) : T.startLesson(nextIndex + 1),
            detail: nextItem.step > 0
                ? T.lessonDetailInProgress(next.title, nextItem.step + 1, next.steps, next.minutes)
                : T.lessonDetail(next.title, next.minutes),
          )
        else
          ActionRow(
            key: const ValueKey('home-lesson'),
            primary: true,
            icon: 'trophy',
            title: T.trailAllDone,
            detail: T.trailAllDoneDetail,
            onTap: () => goToTab(context, AppTab.trilha),
          ),
        gap,
        ActionRow(
          key: const ValueKey('home-daily'),
          icon: 'clock',
          title: T.dailyTitle,
          detail: state.dailyDone ? T.dailyDone : T.dailyOpen,
          onTap: () => openScreen(context, const DailyScreen()),
        ),
        gap,
        const RoadmapRow(key: ValueKey('home-roadmap')),
        if (state.reviewDue.isNotEmpty) ...[
          gap,
          ActionRow(
            key: const ValueKey('home-review'),
            icon: 'sync',
            title: T.reviewTitle,
            detail: T.reviewDue(state.reviewDue.length),
            onTap: () => openScreen(context, const ReviewScreen()),
          ),
        ],
        gap,
        ActionRow(
          key: const ValueKey('home-puzzle'),
          icon: 'puzzle',
          title: T.dailyPuzzle,
          detail: T.yourRating(snapshot.puzzleRating),
          onTap: () => openScreen(context, const PuzzleScreen()),
        ),
        gap,
        ActionRow(
          key: const ValueKey('home-opening'),
          icon: 'book',
          title: T.trainOpening,
          detail: T.variationsSeen(snapshot.openingsSeen, snapshot.openingsTotal),
          onTap: () => openScreen(context, const OpeningsScreen()),
        ),
        gap,
        ActionRow(
          key: const ValueKey('home-game'),
          icon: 'knight',
          title: T.playCpu,
          detail: game != null && game.inProgress
              ? T.gameInProgress
              : T.levelLine(snapshot.level, levelName(snapshot.level)),
          onTap: () => openScreen(context, const GameScreen()),
        ),
        gap,
        ActionRow(
          key: const ValueKey('home-album'),
          icon: 'book',
          title: T.albumTitle,
          detail: T.albumCount(
            lessons.where((lesson) => items[lesson.id]?.done ?? false).length,
            lessons.length,
          ),
          onTap: () => openScreen(context, const AlbumScreen()),
        ),
        gap,
        GlassCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              CardTitle(
                T.yourTrail,
                icon: 'trail',
                detail: T.trailSummary(T.trailLevelNames[current.id] ?? current.title, doneInLevel, current.lessons.length),
              ),
              SizedBox(height: em * .6),
              ProgressBar(
                value: current.lessons.isEmpty ? 0 : doneInLevel / current.lessons.length,
                label: T.trailProgress,
              ),
            ],
          ),
        ),
      ],
    );
  }
}

/// O foco do Início (CLB-03): o tabuleiro da lição e uma ação.
class _Focus extends StatelessWidget {
  const _Focus({super.key, required this.lessonId, required this.step, required this.icon, required this.title, required this.detail});

  final String lessonId;
  final int step;
  final String icon;
  final String title;
  final String detail;

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final tk = context.tk;
    final em = context.em;
    void open() => openScreen(context, LessonScreen(lessonId: lessonId));
    return Tappable(
      onTap: open,
      child: Container(
        padding: EdgeInsets.all(em),
        decoration: BoxDecoration(
          color: tk.surf,
          borderRadius: BorderRadius.circular(22),
          border: Border.all(color: tk.traco, width: 2),
          boxShadow: stickerShadow(tk, 4),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                PIcon(icon, size: em * 1.4, color: tk.ink),
                SizedBox(width: em * .5),
                Expanded(
                  child: Text(title, style: ts(context, size: 1.4, weight: FontWeight.w800, height: 1.15).copyWith(fontFamily: kDisplayFamily)),
                ),
              ],
            ),
            Text(detail, style: ts(context, size: .85, color: tk.ink3, weight: FontWeight.w600)),
            SizedBox(height: em * .6),
            FutureBuilder<Lesson>(
              future: state.content.lesson(lessonId),
              builder: (context, snapshot) {
                final lesson = snapshot.data;
                if (lesson == null || lesson.steps.isEmpty) return const SizedBox.shrink();
                final position = Position.tryFen(lesson.steps[step < lesson.steps.length ? step : 0].fen);
                if (position == null) return const SizedBox.shrink();
                return Center(
                  child: SizedBox(
                    width: em * 17,
                    child: IgnorePointer(
                      child: ExcludeSemantics(
                        child: BoardFrame(child: ChessBoard(pieces: position.pieces, orientation: position.turn)),
                      ),
                    ),
                  ),
                );
              },
            ),
            SizedBox(height: em * .8),
            IgnorePointer(child: ExcludeSemantics(child: PButton(T.playLesson, onPressed: open))),
          ],
        ),
      ),
    );
  }
}
