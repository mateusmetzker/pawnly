/**
 * O tom do Pip (MAS-03, MAS-04, MAS-07): uma frase curta, que incentiva e
 * nunca culpa, ameaça nem apressa. Os testes de texto da web e os validadores
 * de conteúdo usam esta mesma regra.
 */
export const PIP_SENTENCE_MAX = 100

const FORBIDDEN: readonly { pattern: RegExp; label: string }[] = [
  { pattern: /voc[eê] vai perder/i, label: 'ameaça ("você vai perder")' },
  { pattern: /vai perder (a|sua) sequ[eê]ncia/i, label: 'ameaça (perder a sequência)' },
  { pattern: /n[aã]o perca/i, label: 'urgência ("não perca")' },
  { pattern: /[uú]ltima chance/i, label: 'urgência ("última chance")' },
  { pattern: /agora ou nunca/i, label: 'urgência ("agora ou nunca")' },
  { pattern: /antes que seja tarde/i, label: 'urgência ("antes que seja tarde")' },
  { pattern: /\b(corra|depressa|r[aá]pido,? antes)\b/i, label: 'urgência (pressa)' },
  { pattern: /\bculpa\b/i, label: 'culpa' },
  { pattern: /\bvergonha\b/i, label: 'culpa ("vergonha")' },
  { pattern: /\bfracass/i, label: 'culpa ("fracasso")' },
  { pattern: /\bdecepcion/i, label: 'culpa ("decepção")' },
  { pattern: /voc[eê] (falhou|errou)/i, label: 'culpa ("você errou")' },
  { pattern: /\bp[eé]ssim/i, label: 'culpa ("péssimo")' },
  { pattern: /\bburr[oa]/i, label: 'culpa (ofensa)' },
]

/** A primeira expressão de culpa, ameaça ou urgência do texto, ou `null` se não houver. */
export function toneProblem(text: string): string | null {
  return FORBIDDEN.find(({ pattern }) => pattern.test(text))?.label ?? null
}
