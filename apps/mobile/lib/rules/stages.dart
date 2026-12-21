/// Lições concluídas para o Pip chegar a cada fase: peão, cachecol, óculos, chapéu, capa e dama.
/// Os mesmos marcos de `PIP_STAGES`, no core.
const List<int> kPipStages = [0, 3, 6, 12, 24, 36];

int pipStageOf(int lessonsDone) => kPipStages.lastIndexWhere((needed) => lessonsDone >= needed);
