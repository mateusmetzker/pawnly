import '../api/models.dart';

/// Quanto a pessoa já tem de cada métrica do roteiro, tirado do snapshot.
typedef RoadmapCounts = ({int lessons, int puzzles, int puzzleRating, int openings, int gameWins});

/// Conta nova, ou antes do primeiro sync.
const RoadmapCounts kNoCounts = (lessons: 0, puzzles: 0, puzzleRating: 600, openings: 0, gameWins: 0);

typedef GoalProgress = ({RoadmapGoal goal, bool done, int? current});

class PhaseProgress {
  const PhaseProgress(this.goals);
  final List<GoalProgress> goals;
  int get done => goals.where((goal) => goal.done).length;
  int get total => goals.length;
}

/// A mesma regra de `roadmapProgress` do core (RGM-04, RGM-05): os casos de `roadmap-cases.json`
/// provam as duas.
({int current, List<PhaseProgress> phases}) roadmapProgress(
  Roadmap roadmap,
  RoadmapCounts counts,
  Set<String> marked,
  int? rating,
) {
  int? measure(String? metric) => switch (metric) {
    'lessons' => counts.lessons,
    'puzzles' => counts.puzzles,
    'puzzleRating' => counts.puzzleRating,
    'openings' => counts.openings,
    'gameWins' => counts.gameWins,
    _ => null,
  };
  final phases = [
    for (final phase in roadmap.phases)
      PhaseProgress([
        for (final goal in phase.goals)
          () {
            final current = measure(goal.metric);
            final target = goal.target;
            final done = current == null || target == null ? marked.contains(goal.id) : current >= target;
            return (goal: goal, done: done, current: current);
          }(),
      ]),
  ];
  final byRating = rating == null
      ? -1
      : roadmap.phases.indexWhere((phase) => rating >= phase.from && (phase.to == null || rating < phase.to!));
  final open = phases.indexWhere((phase) => phase.done < phase.total);
  return (current: byRating >= 0 ? byRating : (open >= 0 ? open : phases.length - 1), phases: phases);
}
