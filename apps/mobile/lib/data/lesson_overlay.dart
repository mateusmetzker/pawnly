import '../api/models.dart';
import 'events.dart';

/// O estado de cada lição para a tela: o do snapshot do servidor, mais o que ainda espera na
/// fila do aparelho. Sem rede, a lição concluída aparece como concluída e a seguinte como
/// disponível; o resto do progresso espera o sync.
Map<String, LessonItem> lessonItemsWithPending(TrailView trail, Snapshot? snapshot, List<PawnlyEvent> pending) {
  final pendingDone = <String>{};
  final pendingStep = <String, int>{};
  for (final event in pending) {
    final lessonId = event.payload['lessonId'];
    if (lessonId is! String) continue;
    if (event.kind == EventKinds.lessonCompleted) pendingDone.add(lessonId);
    if (event.kind == EventKinds.lessonStepDone) {
      final next = (event.payload['step'] as int) + 1;
      if (next > (pendingStep[lessonId] ?? 0)) pendingStep[lessonId] = next;
    }
  }
  final items = <String, LessonItem>{};
  String? previous;
  var previousDone = true;
  for (final lesson in trail.lessons) {
    final base = snapshot?.lessonItems[lesson.id];
    final done = (base?.done ?? false) || pendingDone.contains(lesson.id);
    final localStep = pendingStep[lesson.id] ?? 0;
    final step = base != null && base.step > localStep ? base.step : localStep;
    if (done) {
      items[lesson.id] = const LessonItem(state: 'done', step: 0, requires: null);
    } else if ((base != null && !base.locked) || previousDone) {
      items[lesson.id] = LessonItem(state: 'available', step: step, requires: null);
    } else {
      items[lesson.id] = LessonItem(state: 'locked', step: step, requires: base?.requires ?? previous);
    }
    previous = lesson.id;
    previousDone = done;
  }
  return items;
}
