import { createHash } from 'node:crypto'

export interface Voz {
  /** Quem gera. Sem o campo, é a voz antiga do Speechify, que o gerador não usa mais (AD-009). */
  provedor?: 'elevenlabs'
  id: string
  idioma: string
  modelo: string
  /** Só a voz que o usuário ouviu e escolheu é gerada. */
  aprovada: boolean
}

/** A voz do áudio das lições que já existe. */
const ANTIGA: Voz = { id: 'fabio-agent', idioma: 'pt-BR', modelo: 'simba-3.5', aprovada: true }

/**
 * As duas vozes: a das aulas e a própria do Pip. O usuário vai escolher ambas no ElevenLabs; cada
 * uma entra aqui assim:
 * `{ provedor: 'elevenlabs', id: '<voice_id>', idioma: 'pt', modelo: '<model_id>', aprovada: true }`.
 * Depois: `gerar-aulas.ts`, `gerar-aulas-aberturas.ts` (as chaves mudam) e `gerar-voz.ts`.
 * Uma fala do Pip é a que o roteiro chaveia com `chaveDaFala(texto, VOZES.pip)`.
 */
export const VOZES: { aulas: Voz; pip: Voz } = { aulas: ANTIGA, pip: ANTIGA }

/** Se o gerador pode gerar com esta voz. */
export const podeGerar = (voz: Voz): boolean => voz.provedor === 'elevenlabs' && voz.aprovada

/** O nome do áudio de uma fala: o resumo da voz e do texto, para só gerar o que mudou. */
export function chaveDaFala(texto: string, voz: Voz = VOZES.aulas): string {
  return createHash('sha256')
    .update(JSON.stringify([voz, texto]))
    .digest('hex')
    .slice(0, 12)
}

/** A voz com que uma chave foi feita. */
export function vozDaChave(chave: string, texto: string): Voz {
  return chave === chaveDaFala(texto, VOZES.pip) ? VOZES.pip : VOZES.aulas
}
