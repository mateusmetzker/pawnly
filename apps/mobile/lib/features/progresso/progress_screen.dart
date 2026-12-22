import 'package:flutter/material.dart';

import 'licenses_screen.dart';
import '../../api/models.dart';
import '../../app.dart';
import '../../l10n/texts.dart';
import '../../pip/pip.dart';
import '../../rules/levels.dart';
import '../../ui/kit.dart';
import '../../ui/sound.dart';
import '../../ui/theme.dart';
import '../inicio/streak_card.dart';
import '../roadmap/roadmap_screen.dart';
import '../trilha/lesson_screen.dart';

/// O progresso: sequência, semana, lições, rating de quebra-cabeças e aberturas vistas (PRG-04),
/// tudo do snapshot que o servidor devolveu. A mesma conta mostra o mesmo progresso do site (MOB-02).
class ProgressScreen extends StatefulWidget {
  const ProgressScreen({super.key});

  @override
  State<ProgressScreen> createState() => _ProgressScreenState();
}

class _ProgressScreenState extends State<ProgressScreen> {
  /// Quantas atividades seriam apagadas ao sair agora (DA-07); `null` fora da confirmação.
  int? _wouldLose;
  bool _leaving = false;

  Future<void> _signOut({bool discard = false}) async {
    if (_leaving) return;
    setState(() => _leaving = true);
    final waiting = await AppScope.read(context).signOut(discardPending: discard);
    if (!mounted) return;
    setState(() {
      _leaving = false;
      _wouldLose = waiting > 0 ? waiting : null;
    });
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final snapshot = state.snapshot;
    final pending = state.pendingCount;
    return PawnlyPage(
      tab: AppTab.progresso,
      onSelectTab: (tab) => goToTab(context, tab),
      children: [
        AppHeader(
          leading: const Mark(),
          title: T.progressTitle,
          subtitle: pending > 0 ? T.pendingCount(pending) : (snapshot != null && snapshot.isEmpty ? T.newAccount : T.syncedNow),
          trailing: pending > 0 || state.offline
              ? const Pill(T.waitingNetwork, key: ValueKey('sync-pill'), icon: 'wifioff')
              : const Pill(T.upToDate, key: ValueKey('sync-pill'), icon: 'check', accent: true),
        ),
        if (state.offline) const OfflineNotice(),
        if (snapshot == null) LoadError(text: T.noSnapshot, onRetry: state.sync) else ..._progress(context, snapshot),
        _account(context),
        SwitchRow(
          label: T.soundsLabel,
          value: pieceSounds,
          onChanged: (value) {
            setState(() => pieceSounds = value);
            AppScope.read(context).prefs.setBool('pawnly.sons', value);
          },
        ),
        const _ThemeCard(),
        PButton(
          T.licenses,
          key: const ValueKey('licenses'),
          ghost: true,
          compact: true,
          onPressed: () => openScreen(context, const LicensesScreen()),
        ),
      ],
    );
  }

  List<Widget> _progress(BuildContext context, Snapshot snapshot) {
    final em = context.em;
    if (snapshot.isEmpty) {
      // MAS-08: conta nova. O Pip, uma frase que diz o porquê e um botão.
      return [
        StreakCard(snapshot: snapshot),
        PipEmpty(
          text: T.emptyProgressPip,
          action: PButton(
            T.firstLesson,
            key: const ValueKey('first-lesson'),
            arrow: true,
            onPressed: snapshot.nextLesson == null
                ? () => goToTab(context, AppTab.trilha)
                : () => openScreen(context, LessonScreen(lessonId: snapshot.nextLesson!)),
          ),
        ),
      ];
    }
    final activeDays = snapshot.calendar.where((day) => day.active).length;
    return [
      // MAS-07: sem atividade hoje e com sequência, o Pip sono convida, sem culpa nem pressa.
      if (!snapshot.activeToday && snapshot.streakCurrent > 0)
        const PipSay(T.sleepyPip, key: ValueKey('sleepy-pip'), mood: PipMood.sono),
      StreakCard(snapshot: snapshot, showRecord: true),
      const RoadmapRow(key: ValueKey('progress-roadmap')),
      GlassCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            CardTitle(T.lessons, icon: 'cap', detail: T.lessonsOf(snapshot.lessonsDone, snapshot.lessonsTotal)),
            SizedBox(height: em * .6),
            ProgressBar(
              value: snapshot.lessonsTotal == 0 ? 0 : snapshot.lessonsDone / snapshot.lessonsTotal,
              label: T.lessons,
            ),
          ],
        ),
      ),
      IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(
              child: GlassCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const CardTitle(T.puzzles, icon: 'puzzle'),
                    Padding(
                      padding: EdgeInsets.symmetric(vertical: em * .2),
                      child: Text(
                        '${snapshot.puzzleRating}',
                        key: const ValueKey('progress-rating'),
                        style: ts(context, size: 2, weight: FontWeight.w500, height: 1.2, spacing: -.04),
                      ),
                    ),
                    Pill(T.weekGain(snapshot.puzzleWeekGain), accent: true),
                    SizedBox(height: em * .35),
                    Text(
                      T.levelLine(snapshot.level, levelName(snapshot.level)),
                      style: ts(context, size: .82, color: context.tk.ink3),
                    ),
                  ],
                ),
              ),
            ),
            SizedBox(width: em * .7),
            Expanded(
              child: GlassCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const CardTitle(T.openings, icon: 'book'),
                    Padding(
                      padding: EdgeInsets.symmetric(vertical: em * .2),
                      child: Text.rich(
                        TextSpan(
                          children: [
                            TextSpan(
                              text: '${snapshot.openingsSeen}',
                              style: ts(context, size: 2, weight: FontWeight.w500, height: 1.2, spacing: -.04),
                            ),
                            TextSpan(text: ' / ${snapshot.openingsTotal}', style: ts(context, color: context.tk.ink3)),
                          ],
                        ),
                        key: const ValueKey('progress-openings'),
                      ),
                    ),
                    const Pill(T.variationsSeenPill),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
      GlassCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            CardTitle(T.lastWeeks, icon: 'calendar', detail: T.activeDays(activeDays)),
            SizedBox(height: em * .8),
            Align(
              alignment: Alignment.centerLeft,
              child: ActivityCalendar(days: [for (final day in snapshot.calendar) day.active]),
            ),
          ],
        ),
      ),
      GlassCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            CardTitle(T.games, icon: 'knight', detail: T.gamesPlayed(snapshot.gamesPlayed)),
            SizedBox(height: em * .4),
            Text(
              T.gamesLine(snapshot.gamesWon, snapshot.gamesDrawn, snapshot.gamesLost),
              key: const ValueKey('progress-games'),
              style: ts(context, size: .92, color: context.tk.ink2),
            ),
          ],
        ),
      ),
    ];
  }

  Widget _account(BuildContext context) {
    final state = AppScope.of(context);
    final em = context.em;
    final email = state.session?.email ?? '';
    final wouldLose = _wouldLose;
    return GlassCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Avatar(email.isEmpty ? 'P' : email[0]),
              SizedBox(width: em * .7),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(T.account, style: ts(context, weight: FontWeight.w500, height: 1.25)),
                    Text(
                      email,
                      key: const ValueKey('account-email'),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: ts(context, size: .85, color: context.tk.ink3),
                    ),
                  ],
                ),
              ),
            ],
          ),
          SizedBox(height: em * .7),
          if (wouldLose != null) ...[
            FeedbackBar(T.signOutPending(wouldLose), key: const ValueKey('signout-warning'), tone: FeedbackTone.no, icon: 'wifioff'),
            SizedBox(height: em * .5),
            ButtonRow(
              children: [
                PButton(T.stay, ghost: true, onPressed: () => setState(() => _wouldLose = null)),
                PButton(
                  T.signOutAnyway,
                  key: const ValueKey('signout-anyway'),
                  onPressed: _leaving ? null : () => _signOut(discard: true),
                ),
              ],
            ),
          ] else
            PButton(
              T.signOut,
              key: const ValueKey('signout'),
              icon: 'exit',
              ghost: true,
              onPressed: _leaving ? null : _signOut,
            ),
        ],
      ),
    );
  }
}

/// Claro, escuro ou automático (o do aparelho).
class _ThemeCard extends StatelessWidget {
  const _ThemeCard();

  @override
  Widget build(BuildContext context) => GlassCard(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(T.themeTitle, style: ts(context, weight: FontWeight.w500)),
        SizedBox(height: context.em * .5),
        ValueListenableBuilder<ThemeMode>(
          valueListenable: AppScope.scopeOf(context).theme,
          builder: (context, mode, _) => Segmented<ThemeMode>(
            label: T.themeTitle,
            options: const [
              (ThemeMode.light, T.themeLight),
              (ThemeMode.dark, T.themeDark),
              (ThemeMode.system, T.themeAuto),
            ],
            value: mode,
            onChanged: (value) => chooseTheme(context, value),
          ),
        ),
      ],
    ),
  );
}
