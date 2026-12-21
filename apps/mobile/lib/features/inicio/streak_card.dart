import 'package:flutter/material.dart';

import '../../api/models.dart';
import '../../l10n/texts.dart';
import '../../ui/kit.dart';
import '../../ui/theme.dart';

/// O cartão noturno da sequência (`.card.n`): a chama, os dias seguidos e a semana.
class StreakCard extends StatelessWidget {
  const StreakCard({super.key, required this.snapshot, this.showGoal = false, this.showRecord = false});

  final Snapshot snapshot;

  /// A etiqueta "Meta de hoje", na tela inicial.
  final bool showGoal;

  /// O recorde ao lado dos dias seguidos, na tela de progresso.
  final bool showRecord;

  @override
  Widget build(BuildContext context) => GlassCard(
    night: true,
    child: Builder(
      builder: (context) {
        final tk = context.tk;
        final em = context.em;
        final streak = snapshot.streakCurrent;
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                Container(
                  width: em * 2.7,
                  height: em * 2.7,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(color: tk.volt, shape: BoxShape.circle),
                  child: PIcon('flame', size: em * 1.4, color: tk.voltInk),
                ),
                SizedBox(width: em * .7),
                Expanded(
                  child: Semantics(
                    label: T.streakFull(streak),
                    child: ExcludeSemantics(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '$streak',
                            key: const ValueKey('streak-count'),
                            style: ts(context, size: 2.8, weight: FontWeight.w600, height: 1, spacing: -.04),
                          ),
                          Text(
                            showRecord ? T.streakRecord(streak, snapshot.streakBest) : T.streakLabel(streak),
                            style: ts(context, size: .82, color: tk.onNight2),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
                if (showGoal) Pill(snapshot.activeToday ? T.goalDone : T.goal, volt: true),
              ],
            ),
            SizedBox(height: em * .8),
            WeekRow(days: [for (final day in snapshot.week) (active: day.active, today: day.today)]),
          ],
        );
      },
    ),
  );
}
