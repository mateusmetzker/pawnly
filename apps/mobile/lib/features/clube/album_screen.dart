import 'package:flutter/material.dart';

import '../../api/models.dart';
import '../../app.dart';
import '../../l10n/texts.dart';
import '../../pip/characters.dart';
import '../../rules/stages.dart';
import '../../theme/tokens.dart';
import '../../ui/kit.dart';
import '../../ui/theme.dart';

const _byIcon = {'pawn': 'p', 'knight': 'n', 'bishop': 'b', 'rook': 'r', 'queen': 'q', 'king': 'k', 'crown': 'q'};
const _cast = ['p', 'n', 'b', 'r', 'q', 'k'];

/// O caderno do clube (CLB-10), as fases do Pip (CLB-07) e os colegas (CLB-04).
class AlbumScreen extends StatefulWidget {
  const AlbumScreen({super.key});

  @override
  State<AlbumScreen> createState() => _AlbumScreenState();
}

class _AlbumScreenState extends State<AlbumScreen> {
  int? _shown;

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    return ScreenFrame(
      child: Loader<TrailView>(
        load: state.content.trail,
        onRetry: state.content.forget,
        builder: (context, trail) => _page(context, trail),
      ),
    );
  }

  Widget _page(BuildContext context, TrailView trail) {
    final tk = context.tk;
    final em = context.em;
    final items = AppScope.of(context).lessonItems(trail);
    final lessons = trail.lessons;
    final done = lessons.where((lesson) => items[lesson.id]?.done ?? false).length;
    final current = pipStageOf(done);
    final stage = _shown ?? current;
    return PawnlyPage(
      children: [
        AppHeader(
          leading: const IcoSquare('book'),
          title: T.albumTitle,
          subtitle: T.albumCount(done, lessons.length),
          trailing: IconBtn('x', label: T.closeLesson, onPressed: () => Navigator.of(context).pop()),
        ),
        GlassCard(
          child: GridView.count(
            crossAxisCount: 6,
            childAspectRatio: .75,
            mainAxisSpacing: 6,
            crossAxisSpacing: 6,
            shrinkWrap: true,
            padding: EdgeInsets.zero,
            physics: const NeverScrollableScrollPhysics(),
            children: [
              for (final (index, lesson) in lessons.indexed)
                Semantics(
                  label: (items[lesson.id]?.done ?? false) ? T.stickerGot(lesson.title) : T.stickerMissing(lesson.title),
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      color: (items[lesson.id]?.done ?? false) ? tk.lataoW : null,
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(color: (items[lesson.id]?.done ?? false) ? tk.traco : tk.brd2, width: 2),
                    ),
                    child: Center(
                      child: (items[lesson.id]?.done ?? false)
                          ? Character(_byIcon[lesson.icon] ?? _cast[index % _cast.length], width: em * 2.4)
                          : ExcludeSemantics(child: Text('${index + 1}', style: ts(context, size: .8, color: tk.ink3))),
                    ),
                  ),
                ),
            ],
          ),
        ),
        GlassCard(
          child: Column(
            children: [
              const CardTitle(T.stagesTitle, icon: 'crown'),
              Character('p', width: em * 8, stage: stage),
              Text(T.stageNames[stage], style: ts(context, size: 1.4, weight: FontWeight.w800).copyWith(fontFamily: kDisplayFamily)),
              Text(stage <= current ? T.stageHave : T.stageNeed(kPipStages[stage] - done), style: ts(context, size: .85, color: tk.ink3)),
              SizedBox(height: em * .6),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                alignment: WrapAlignment.center,
                children: [
                  for (final (index, name) in T.stageNames.indexed)
                    PButton(name, ghost: index != stage, compact: true, onPressed: () => setState(() => _shown = index)),
                ],
              ),
            ],
          ),
        ),
        GlassCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const CardTitle(T.castTitle, icon: 'smile'),
              for (final (piece, name, line) in T.cast)
                Padding(
                  padding: EdgeInsets.only(top: em * .6),
                  child: Row(
                    children: [
                      Character(piece, width: em * 3),
                      SizedBox(width: em * .8),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(name, style: ts(context, weight: FontWeight.w700)),
                            Text(line, style: ts(context, size: .85, color: tk.ink3)),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }
}
