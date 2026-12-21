import { hash, verify } from '@node-rs/argon2'

/**
 * Senhas com argon2id (T-04). Os parâmetros são os recomendados pela OWASP
 * para argon2id (19 MiB, 2 passagens, 1 thread) e ficam escritos aqui para
 * não mudarem com a biblioteca. O algoritmo padrão do `@node-rs/argon2` é o
 * argon2id.
 */
const OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const

export function hashPassword(password: string): Promise<string> {
  return hash(password, OPTIONS)
}

/** Hash de uma senha que ninguém tem: o login de conta que não existe gasta o mesmo que o de senha errada. */
let decoy: Promise<string> | undefined

/**
 * Confere a senha. Sem hash guardado (conta que não existe, ou conta só do
 * Google) o argon2 roda do mesmo jeito contra um hash fixo e a resposta é
 * sempre `false`: o tempo não diz se o e-mail tem conta (AUTH-03).
 */
export async function verifyPassword(stored: string | null, password: string): Promise<boolean> {
  if (stored === null) {
    decoy ??= hashPassword('pawnly:conta-que-nao-existe')
    await verify(await decoy, password).catch(() => false)
    return false
  }
  try {
    return await verify(stored, password)
  } catch {
    // Hash guardado ilegível: ninguém entra com ele.
    return false
  }
}
