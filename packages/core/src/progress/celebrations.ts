import type { Celebration, Snapshot } from '../contract/snapshot'

/**
 * O que comemorar quando o progresso muda (MAS-06): subir de nível e fechar
 * um nível da trilha.
 */
export function celebrations(prev: Snapshot, next: Snapshot): Celebration[] {
  const found: Celebration[] = []
  if (next.level > prev.level) found.push({ kind: 'level_up', level: next.level })
  for (const level of next.lessons.levels) {
    const before = prev.lessons.levels.find((item) => item.id === level.id)
    if (level.complete && before !== undefined && !before.complete) {
      found.push({ kind: 'trail_level_done', levelId: level.id })
    }
  }
  return found
}
