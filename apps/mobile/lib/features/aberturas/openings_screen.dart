import 'package:flutter/material.dart';

import '../../api/models.dart';
import '../../app.dart';
import '../../data/events.dart';
import '../../l10n/texts.dart';
import '../../pip/pip.dart';
import '../../ui/kit.dart';
import '../../ui/theme.dart';
import 'opening_training_screen.dart';

/// As variações de uma abertura que a pessoa já viu: as do snapshot do servidor, mais as que
/// ainda esperam na fila do aparelho.
Set<String> seenVariations(BuildContext context, String openingId) {
  final state = AppScope.of(context);
  return {
    ...?state.snapshot?.openingItems[openingId]?.seen,
    for (final event in state.pendingEvents)
      if (event.kind == EventKinds.openingLineCompleted && event.payload['openingId'] == openingId)
        event.payload['variationId'] as String,
  };
}

/// A lista de aberturas: nome, cor que a pessoa treina, nível e variações vistas (OPN-01).
class OpeningsScreen extends StatelessWidget {
  const OpeningsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final em = context.em;
    return ScreenFrame(
      child: PawnlyPage(
        tab: AppTab.treinar,
        onSelectTab: (tab) => goToTab(context, tab),
        children: [
          const AppHeader(
            leading: IcoSquare('book', tone: IcoTone.ink),
            title: T.openings,
            subtitle: T.openingsSubtitle,
          ),
          if (state.offline) const OfflineNotice(),
          Loader<List<OpeningSummary>>(
            load: state.content.openings,
            onRetry: state.content.forget,
            builder: (context, openings) {
              if (openings.isEmpty) {
                return PipEmpty(
                  text: T.noOpeningsPip,
                  mood: PipMood.pensando,
                  action: PButton(T.seeTrail, arrow: true, onPressed: () => goToTab(context, AppTab.trilha)),
                );
              }
              return Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  for (final (index, opening) in openings.indexed) ...[
                    if (index > 0) SizedBox(height: em * .55),
                    ListRow(
                      key: ValueKey('opening-${opening.id}'),
                      icon: 'book',
                      title: opening.name,
                      detail: T.openingRow(
                        T.colorNames[opening.color] ?? opening.color,
                        opening.level,
                        T.variationsSeen(
                          seenVariations(context, opening.id)
                              .where((id) => opening.variations.any((variation) => variation.id == id))
                              .length,
                          opening.variations.length,
                        ),
                      ),
                      trailingIcon: 'arrow',
                      onTap: () => openScreen(context, OpeningTrainingScreen(openingId: opening.id)),
                    ),
                  ],
                ],
              );
            },
          ),
        ],
      ),
    );
  }
}
