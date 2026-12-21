import { createHash } from 'node:crypto'

/** A voz aprovada das aulas. Mudar qualquer campo gera áudio novo para todas as falas. */
export const VOZ = { id: 'leticia-agent', idioma: 'pt-BR', modelo: 'simba-3.5', aprovada: true } as const

/** O nome do áudio de uma fala: o resumo da voz e do texto, para só gerar o que mudou. */
export function chaveDaFala(texto: string): string {
  return createHash('sha256')
    .update(JSON.stringify([VOZ, texto]))
    .digest('hex')
    .slice(0, 12)
}
