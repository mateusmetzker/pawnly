import 'dart:math';

import '../api/models.dart';

/// Os tipos de evento do contrato (`EventKind`).
abstract final class EventKinds {
  static const lessonStepDone = 'lesson.step_done';
  static const lessonCompleted = 'lesson.completed';
  static const puzzleSolved = 'puzzle.solved';
  static const openingTrainingStarted = 'opening.training_started';
  static const openingLineCompleted = 'opening.line_completed';
  static const gameFinished = 'game.finished';
  static const mistakeMade = 'mistake.made';
  static const reviewSolved = 'review.solved';
  static const dailySolved = 'daily.solved';
  static const roadmapGoalMarked = 'roadmap.goal_marked';
  static const roadmapRatingSet = 'roadmap.rating_set';
}

String _two(int value) => value.toString().padLeft(2, '0');

/// UUID v4 em minúsculas.
String uuidV4(Random random) {
  final bytes = List<int>.generate(16, (_) => random.nextInt(256));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  final hex = [for (final byte in bytes) byte.toRadixString(16).padLeft(2, '0')].join();
  return '${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20)}';
}

/// O instante em UTC com milissegundos, como o contrato pede (`2026-12-20T14:03:27.512Z`).
String instantOf(DateTime now) =>
    DateTime.fromMillisecondsSinceEpoch(now.millisecondsSinceEpoch, isUtc: true).toIso8601String();

/// O dia do calendário no relógio do aparelho (`YYYY-MM-DD`).
String localDateOf(DateTime now) {
  final local = now.toLocal();
  return '${local.year.toString().padLeft(4, '0')}-${_two(local.month)}-${_two(local.day)}';
}

/// Cria um evento de progresso. O dia (`localDate`) é o do aparelho no instante [now] e nunca
/// mais é recalculado (PRG-01, N2).
PawnlyEvent newEvent(String kind, Json payload, {required DateTime now, required String tz, required Random random}) =>
    PawnlyEvent(
      id: uuidV4(random),
      kind: kind,
      payload: payload,
      occurredAt: instantOf(now),
      localDate: localDateOf(now),
      tz: tz,
    );
