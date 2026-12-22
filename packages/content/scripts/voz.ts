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

const elevenlabs = (id: string): Voz => ({
  provedor: 'elevenlabs',
  id,
  idioma: 'pt',
  modelo: 'eleven_multilingual_v2',
  aprovada: true,
})

/**
 * As duas vozes, escolhidas pelo usuário (AD-009): Will Deep narra as aulas e Nikolas é o Pip.
 * Do Pip são a vez, a dica, o acerto e o "por quê?" das lições; explicações e aberturas são das aulas.
 * Uma fala do Pip é a que o roteiro chaveia com `chaveDaFala(texto, VOZES.pip)`. Trocar uma voz
 * muda as chaves: rode `gerar-aulas.ts`, `gerar-aulas-aberturas.ts` e `gerar-voz.ts`.
 */
export const VOZES: { aulas: Voz; pip: Voz } = {
  aulas: elevenlabs('CstacWqMhJQlnfLPxRG4'),
  pip: elevenlabs('qFUlzR6oDn8rdvk5O5jr'),
}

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
