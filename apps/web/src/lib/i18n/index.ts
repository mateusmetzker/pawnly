import coreTexts from '@pawnly/core/i18n/pt-BR.json'

/**
 * Textos da interface (UI-03). PT-BR é o único idioma da v1.
 *
 * Cada pasta de feature traz o seu `i18n/pt-BR.json`; o kit traz
 * `ui/i18n/pt-BR.json` e a casca, `app/i18n/pt-BR.json`. O carregador junta
 * todos por glob: uma feature nova registra os seus textos só por existir. O
 * vocabulário de domínio do core entra com o prefixo `core.`.
 *
 * Convenções: as chaves de uma feature começam pelo nome da pasta dela
 * (`trilha.titulo`); toda frase do Pip tem um segmento `pip` na chave
 * (`trilha.pip.concluida`), e os testes de texto cobram dela o limite de 100
 * caracteres e o tom (MAS-03, MAS-07).
 *
 * Formato do arquivo: objeto aninhado ou chaves com ponto; as duas formas
 * viram a mesma chave (`{"trilha": {"titulo": "..."}}` é `trilha.titulo`).
 * A mesma chave em dois arquivos é erro na carga.
 */

export const LOCALE = 'pt-BR'

export type TextParams = Record<string, string | number>
export type Dictionary = Record<string, string>

function flatten(node: unknown, prefix: string, source: string, out: Dictionary, owners: Map<string, string>): void {
  if (typeof node === 'string') {
    const owner = owners.get(prefix)
    if (owner !== undefined) {
      throw new Error(`i18n: a chave "${prefix}" existe em ${owner} e em ${source}`)
    }
    owners.set(prefix, source)
    out[prefix] = node
    return
  }
  if (node === null || typeof node !== 'object' || Array.isArray(node)) {
    throw new Error(`i18n: "${prefix}" em ${source} não é texto nem objeto`)
  }
  for (const [key, value] of Object.entries(node)) {
    flatten(value, prefix === '' ? key : `${prefix}.${key}`, source, out, owners)
  }
}

/** Junta os arquivos (caminho -> conteúdo) num dicionário plano. Falha com chave repetida. */
export function buildDictionary(sources: Record<string, unknown>): Dictionary {
  const out: Dictionary = {}
  const owners = new Map<string, string>()
  for (const source of Object.keys(sources).sort()) {
    flatten(sources[source], '', source, out, owners)
  }
  return out
}

function fill(text: string, params?: TextParams): string {
  if (params === undefined) return text
  return text.replace(/\{\{?\s*([A-Za-z0-9_]+)\s*\}?\}/g, (whole, name: string) => {
    const value = params[name]
    return value === undefined ? whole : String(value)
  })
}

function missing(key: string): string {
  // Nos testes uma chave errada falha na hora; na tela, aparece a própria chave.
  if (import.meta.env.MODE === 'test') {
    throw new Error(`i18n: chave sem texto: "${key}"`)
  }
  if (import.meta.env.DEV) console.warn(`i18n: chave sem texto: "${key}"`)
  return key
}

export interface Translator {
  /** Diz se a chave tem texto. */
  hasText(key: string): boolean
  /** Texto da chave, com `{nome}` trocado pelos parâmetros. */
  t(key: string, params?: TextParams): string
  /**
   * Texto com plural. Formas: `chave.one` (quando `count` é 1) e `chave.other`
   * (os demais); `chave.zero` é opcional. `{count}` entra sozinho nos parâmetros.
   */
  tn(key: string, count: number, params?: TextParams): string
}

export function createTranslator(dictionary: Readonly<Dictionary>): Translator {
  return {
    hasText: (key) => dictionary[key] !== undefined,
    t(key, params) {
      const text = dictionary[key]
      return text === undefined ? missing(key) : fill(text, params)
    },
    tn(key, count, params) {
      const forms = count === 0 ? ['zero', 'other'] : count === 1 ? ['one', 'other'] : ['other']
      for (const form of forms) {
        const text = dictionary[`${key}.${form}`] ?? dictionary[`${key}_${form}`]
        if (text !== undefined) return fill(text, { count, ...params })
      }
      return missing(`${key}.other`)
    },
  }
}

const dictionary: Readonly<Dictionary> = Object.freeze(
  buildDictionary({
    '@pawnly/core/i18n/pt-BR.json': { core: coreTexts },
    ...import.meta.glob('../../features/*/i18n/pt-BR.json', { eager: true, import: 'default' }),
    ...import.meta.glob('../../ui/i18n/pt-BR.json', { eager: true, import: 'default' }),
    ...import.meta.glob('../../app/i18n/pt-BR.json', { eager: true, import: 'default' }),
  }),
)

const translator = createTranslator(dictionary)

export const hasText: Translator['hasText'] = translator.hasText
export const t: Translator['t'] = translator.t
export const tn: Translator['tn'] = translator.tn

/** Todos os textos carregados (chave -> texto). Só leitura; usado pelos testes de texto. */
export function allTexts(): Readonly<Dictionary> {
  return dictionary
}
