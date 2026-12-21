/// Regra 1 das cinco que o app reimplementa: o lance esperado do passo da lição.
library;

enum StepVerdict { expected, other }

/// Compara o lance jogado com o esperado do passo (LES-03, LES-04). Qualquer lance diferente,
/// legal ou não, é [StepVerdict.other]: a peça volta e a dica aparece.
StepVerdict checkStepMove(List<String> expected, String uci) =>
    expected.contains(uci) ? StepVerdict.expected : StepVerdict.other;

/// O passo em que a lição abre (LES-07). Se a lição perdeu passos, volta para o último que existe.
int resumeStep(int totalSteps, int savedStep) {
  if (totalSteps <= 0) return 0;
  return savedStep.clamp(0, totalSteps - 1);
}

/// Tempo entre o acerto e o próximo passo. LES-03 pede até 500 ms.
const Duration kStepAdvance = Duration(milliseconds: 350);
