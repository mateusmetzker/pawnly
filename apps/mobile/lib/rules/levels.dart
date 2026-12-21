/// Regra 5 das cinco que o app reimplementa: a tabela de níveis da CPU.
///
/// Os mesmos valores de `packages/core/src/game/levels.json`; um teste de paridade lê o JSON
/// e falha se a tabela divergir.
library;

class CpuLevel {
  const CpuLevel(this.level, this.name, {required this.skill, required this.depth, required this.movetime});

  /// 1 a 8.
  final int level;
  final String name;

  /// Opção UCI `Skill Level`, de 0 a 20.
  final int skill;
  final int depth;

  /// Tempo máximo de busca, em ms.
  final int movetime;
}

const List<CpuLevel> kLevels = [
  CpuLevel(1, 'Aprendiz', skill: 0, depth: 1, movetime: 200),
  CpuLevel(2, 'Curioso', skill: 2, depth: 2, movetime: 300),
  CpuLevel(3, 'Praticante', skill: 4, depth: 3, movetime: 400),
  CpuLevel(4, 'Intermediário', skill: 7, depth: 5, movetime: 600),
  CpuLevel(5, 'Competidor', skill: 10, depth: 7, movetime: 800),
  CpuLevel(6, 'Forte', skill: 13, depth: 9, movetime: 1000),
  CpuLevel(7, 'Expert', skill: 17, depth: 12, movetime: 2500),
  CpuLevel(8, 'Mestre', skill: 20, depth: 16, movetime: 4000),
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
  return 'go depth ${info.depth} movetime ${info.movetime}';
}

/// A dica usa o motor em força máxima: profundidade 12, até 1 s.
const String kHintGoCommand = 'go depth 12 movetime 1000';
const int kHintMovetime = 1000;
