/// Regra 5 das cinco que o app reimplementa: a tabela dos adversários, por rating (RAT-01).
///
/// Os mesmos valores de `packages/core/src/game/levels.json`; um teste de paridade lê o JSON
/// e falha se a tabela divergir.
library;

class CpuLevel {
  const CpuLevel(
    this.level,
    this.name, {
    required this.rating,
    required this.label,
    this.elo,
    required this.skill,
    this.depth,
    required this.movetime,
  });

  /// 1 a 8. É o que o log de eventos guarda.
  final int level;
  final String name;

  /// Rating aproximado, na escala dos motores (não é rating FIDE).
  final int rating;

  /// Como o rating aparece na tela: `~1500`, `3000+`.
  final String label;

  /// Opção UCI `UCI_Elo` (1320 a 3190), ou nulo quando vale `Skill Level`.
  final int? elo;

  /// Opção UCI `Skill Level`, de 0 a 20; sem efeito quando há [elo].
  final int skill;
  final int? depth;

  /// Tempo máximo de busca, em ms.
  final int movetime;
}

const List<CpuLevel> kLevels = [
  CpuLevel(1, 'Aprendiz', rating: 800, label: '~800', skill: 0, depth: 1, movetime: 200),
  CpuLevel(2, 'Curioso', rating: 1100, label: '~1100', skill: 2, depth: 2, movetime: 300),
  CpuLevel(3, 'Praticante', rating: 1350, label: '~1350', elo: 1350, skill: 20, movetime: 500),
  CpuLevel(4, 'Intermediário', rating: 1500, label: '~1500', elo: 1500, skill: 20, movetime: 600),
  CpuLevel(5, 'Competidor', rating: 1700, label: '~1700', elo: 1700, skill: 20, movetime: 800),
  CpuLevel(6, 'Forte', rating: 2000, label: '~2000', elo: 2000, skill: 20, movetime: 1000),
  CpuLevel(7, 'Expert', rating: 2500, label: '~2500', elo: 2500, skill: 20, movetime: 2000),
  CpuLevel(8, 'Mestre', rating: 3000, label: '3000+', skill: 20, depth: 16, movetime: 4000),
];

CpuLevel levelInfo(int level) => kLevels.firstWhere(
  (item) => item.level == level,
  orElse: () => throw ArgumentError.value(level, 'level', 'nível fora de 1..8'),
);

/// O nome do nível da pessoa (1 a 8), igual ao da CPU (DA-02).
String levelName(int level) => levelInfo(level.clamp(1, 8)).name;

/// O comando UCI de busca do nível: o motor para no que vier primeiro, profundidade ou tempo.
String goCommand(int level) {
  final info = levelInfo(level);
  final depth = info.depth == null ? '' : 'depth ${info.depth} ';
  return 'go ${depth}movetime ${info.movetime}';
}

/// As opções UCI do nível, enviadas antes de cada busca: o motor lembra a anterior.
List<String> engineOptions(int level) {
  final info = levelInfo(level);
  return info.elo == null
      ? ['setoption name UCI_LimitStrength value false', 'setoption name Skill Level value ${info.skill}']
      : ['setoption name UCI_LimitStrength value true', 'setoption name UCI_Elo value ${info.elo}'];
}

/// A dica é sempre em força máxima.
const List<String> kHintOptions = [
  'setoption name UCI_LimitStrength value false',
  'setoption name Skill Level value 20',
];

/// A dica usa o motor em força máxima: profundidade 12, até 1 s.
const String kHintGoCommand = 'go depth 12 movetime 1000';
const int kHintMovetime = 1000;
