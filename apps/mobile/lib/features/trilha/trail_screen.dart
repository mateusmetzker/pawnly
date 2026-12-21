import 'package:flutter/material.dart';

import '../../api/models.dart';
import '../../app.dart';
import '../../l10n/texts.dart';
import '../../pip/pip.dart';
import '../../ui/kit.dart';
import '../../ui/theme.dart';
import 'lesson_screen.dart';

/// A trilha: três níveis, cada lição com título, minutos e estado (LES-01).
class TrailScreen extends StatefulWidget {
  const TrailScreen({super.key});

  @override
  State<TrailScreen> createState() => _TrailScreenState();
}

class _TrailScreenState extends State<TrailScreen> {
  /// A lição bloqueada em que a pessoa tocou: o Pip diz qual vem antes (LES-06).
  String? _lockedId;

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    return PawnlyPage(
      tab: AppTab.trilha,
      onSelectTab: (tab) => goToTab(context, tab),
      children: [
        Loader<TrailView>(
          load: state.content.trail,
          onRetry: state.content.forget,
          builder: (context, trail) => _body(context, trail),
        ),
      ],
    );
  }

  Widget _body(BuildContext context, TrailView trail) {
    final state = AppScope.of(context);
    final em = context.em;
    final gap = SizedBox(height: em * .85);
    final lessons = trail.lessons;
    final items = state.lessonItems(trail);
    final titles = {for (final lesson in lessons) lesson.id: lesson.title};
    final done = lessons.where((lesson) => items[lesson.id]?.done ?? false).length;
    final nextIndex = lessons.indexWhere((lesson) => items[lesson.id]?.state == 'available');
    final nextId = nextIndex < 0 ? null : lessons[nextIndex].id;
    final current = trail.levels.lastWhere(
      (level) => nextId != null ? level.lessons.any((lesson) => lesson.id == nextId) : level.lessons.isNotEmpty,
      orElse: () => trail.levels.first,
    );
    final lockedId = _lockedId;
    final requires = lockedId == null ? null : items[lockedId]?.requires;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AppHeader(
          leading: const Mark(),
          title: T.yourTrail,
          subtitle: T.lessonsCount(done, lessons.length),
          trailing: Pill(T.trailLevelNames[current.id] ?? current.title, icon: 'cap', accent: true),
        ),
        if (state.offline) ...[gap, const OfflineNotice()],
        gap,
        if (lessons.isEmpty)
          const PipEmpty(text: T.trailEmptyPip, mood: PipMood.pensando)
        else ...[
          GlassCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Expanded(child: Text(T.trailProgress, style: ts(context, weight: FontWeight.w500))),
                    Text('${(done * 100 / lessons.length).round()}%', style: ts(context, size: .85, color: context.tk.ink3)),
                  ],
                ),
                SizedBox(height: em * .6),
                ProgressBar(value: done / lessons.length, label: T.trailProgress),
              ],
            ),
          ),
          if (lockedId != null && requires != null && items[lockedId]?.locked == true) ...[
            gap,
            PipSay(T.lockedPip(titles[requires] ?? requires), mood: PipMood.pensando),
            gap,
            PButton(
              T.goToLesson(titles[requires] ?? requires),
              key: const ValueKey('go-required'),
              arrow: true,
              onPressed: items[requires]?.locked == false ? () => _open(requires) : null,
            ),
          ],
          for (final level in trail.levels)
            if (level.lessons.isNotEmpty) ...[
              gap,
              SectionHeader(
                T.trailLevelNames[level.id] ?? level.title,
                icon: 'level',
                detail: T.levelCount(
                  level.lessons.where((lesson) => items[lesson.id]?.done ?? false).length,
                  level.lessons.length,
                ),
              ),
              for (final lesson in level.lessons) ...[
                SizedBox(height: em * .55),
                _row(lesson, items[lesson.id], isNext: lesson.id == nextId, titles: titles),
              ],
            ],
        ],
      ],
    );
  }

  Widget _row(TrailLesson lesson, LessonItem? item, {required bool isNext, required Map<String, String> titles}) {
    final key = ValueKey('lesson-${lesson.id}');
    if (item == null || item.locked) {
      final requires = item?.requires;
      return ListRow(
        key: key,
        icon: lesson.icon,
        title: lesson.title,
        detail: requires == null ? null : T.lessonLocked(titles[requires] ?? requires),
        state: RowState.locked,
        trailingIcon: 'lock',
        onTap: () => setState(() => _lockedId = lesson.id),
      );
    }
    if (item.done) {
      return ListRow(
        key: key,
        icon: lesson.icon,
        title: lesson.title,
        detail: T.lessonDone(lesson.minutes),
        detailIcon: 'clock',
        state: RowState.done,
        trailingIcon: 'check',
        onTap: () => _open(lesson.id),
      );
    }
    return ListRow(
      key: key,
      icon: lesson.icon,
      title: lesson.title,
      detail: item.step > 0
          ? T.lessonInProgress(lesson.minutes, item.step + 1, lesson.steps)
          : T.lessonAvailable(lesson.minutes),
      detailIcon: 'clock',
      state: isNext ? RowState.current : RowState.plain,
      trailingIcon: 'arrow',
      onTap: () => _open(lesson.id),
    );
  }

  void _open(String lessonId) {
    setState(() => _lockedId = null);
    openScreen(context, LessonScreen(lessonId: lessonId));
  }
}
