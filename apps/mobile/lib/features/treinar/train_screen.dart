import 'package:flutter/material.dart';

import '../../app.dart';
import '../../l10n/texts.dart';
import '../../ui/kit.dart';
import '../../ui/theme.dart';
import '../aberturas/openings_screen.dart';
import '../partida/game_screen.dart';
import '../puzzles/puzzle_screen.dart';

/// A aba Treinar: quebra-cabeças, aberturas e partida contra o computador.
class TrainScreen extends StatelessWidget {
  const TrainScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final snapshot = state.snapshot;
    final game = state.localGame;
    return PawnlyPage(
      tab: AppTab.treinar,
      onSelectTab: (tab) => goToTab(context, tab),
      children: [
        const AppHeader(leading: IcoSquare('target', tone: IcoTone.ink), title: T.trainTitle, subtitle: T.trainSubtitle),
        if (state.offline) const OfflineNotice(),
        ActionRow(
          key: const ValueKey('train-puzzles'),
          icon: 'puzzle',
          title: T.puzzles,
          detail: snapshot == null ? T.puzzleTitle : T.puzzlesDetail(snapshot.puzzleRating, snapshot.puzzlesSolved),
          onTap: () => openScreen(context, const PuzzleScreen()),
        ),
        ActionRow(
          key: const ValueKey('train-openings'),
          icon: 'book',
          title: T.openings,
          detail: snapshot == null
              ? T.openingsSubtitle
              : T.variationsSeen(snapshot.openingsSeen, snapshot.openingsTotal),
          onTap: () => openScreen(context, const OpeningsScreen()),
        ),
        ActionRow(
          key: const ValueKey('train-game'),
          icon: 'knight',
          title: T.playCpu,
          detail: game != null && game.inProgress ? T.gameInProgress : T.playCpuDetail,
          onTap: () => openScreen(context, const GameScreen()),
        ),
        SizedBox(height: context.em * .2),
      ],
    );
  }
}
