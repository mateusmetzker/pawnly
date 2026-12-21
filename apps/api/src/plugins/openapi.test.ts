import { readFileSync } from 'node:fs'
import { ERROR_CODES, ROUTES, type RouteDef } from '@pawnly/core'
import { beforeAll, describe, expect, it } from 'vitest'
import { buildOpenApiDocument, OPENAPI_FILE } from '../openapi-document'

interface Operation {
  operationId?: string
  security?: Record<string, string[]>[]
  parameters?: { in: string; name: string; required?: boolean }[]
  requestBody?: { content: Record<string, { schema: unknown }> }
  responses: Record<string, { description?: string; content?: Record<string, { schema: unknown }> }>
}

interface OpenApiDocument {
  openapi: string
  info: { title: string; version: string }
  paths: Record<string, Record<string, Operation>>
  components: {
    schemas: Record<string, { enum?: string[]; properties?: Record<string, unknown> }>
    securitySchemes: Record<string, { type: string; scheme: string }>
  }
}

const routes = Object.entries(ROUTES) as [string, RouteDef][]

/** `/v1/content/lessons/:id` no contrato é `/v1/content/lessons/{id}` no OpenAPI. */
function openApiPath(url: string): string {
  return url.replace(/:([A-Za-z0-9_]+)/g, '{$1}')
}

describe('OpenAPI de /v1', () => {
  let generated: string
  let doc: OpenApiDocument

  beforeAll(async () => {
    generated = await buildOpenApiDocument()
    doc = JSON.parse(generated) as OpenApiDocument
  })

  function operation(def: RouteDef): Operation | undefined {
    return doc.paths[openApiPath(def.url)]?.[def.method.toLowerCase()]
  }

  it('API-02 o arquivo commitado em openapi/pawnly-v1.json é igual ao gerado do contrato', () => {
    const committed = readFileSync(OPENAPI_FILE, 'utf8')

    // Diferente? Rode `npm run openapi` e commite o arquivo junto com a mudança do contrato.
    expect(committed).toBe(generated)
  })

  it('API-02 gerar de novo dá os mesmos bytes', async () => {
    expect(await buildOpenApiDocument()).toBe(generated)
  })

  it('API-02 é um documento OpenAPI 3.1 com título e versão do contrato', () => {
    expect(doc.openapi).toBe('3.1.0')
    expect(doc.info.title).toBe('Pawnly API')
    expect(doc.info.version).toMatch(/^1\.\d+\.\d+$/)
  })

  it.each(routes)('API-02 a rota %s está no documento, com o método e o caminho do contrato', (name, def) => {
    const found = operation(def)

    expect(found).toBeDefined()
    expect(found?.operationId).toBe(name)
  })

  it('API-02 o documento não tem rota que o contrato não tem', () => {
    const documented = Object.entries(doc.paths)
      .flatMap(([path, methods]) => Object.keys(methods).map((method) => `${method.toUpperCase()} ${path}`))
      .sort()
    const contract = routes.map(([, def]) => `${def.method} ${openApiPath(def.url)}`).sort()

    expect(documented).toEqual(contract)
  })

  it.each(routes)('API-02 a rota %s documenta as respostas, o corpo e os parâmetros do contrato', (_name, def) => {
    const found = operation(def) as Operation

    const statuses = [...Object.keys(def.response), ...(def.empty ? [String(def.empty)] : [])].sort()
    expect(Object.keys(found.responses).sort()).toEqual(statuses)
    for (const status of Object.keys(def.response)) {
      expect(found.responses[status]?.content?.['application/json']?.schema).toBeDefined()
    }
    if (def.empty) expect(found.responses[String(def.empty)]?.content).toBeUndefined()

    expect(found.requestBody?.content['application/json']?.schema !== undefined).toBe(def.body !== undefined)

    const inPath = (found.parameters ?? []).filter((parameter) => parameter.in === 'path').map((p) => p.name)
    expect(inPath).toEqual([...def.url.matchAll(/:([A-Za-z0-9_]+)/g)].map((match) => match[1]))
    const hasQuery = (found.parameters ?? []).some((parameter) => parameter.in === 'query')
    expect(hasQuery).toBe(def.query !== undefined)
  })

  it.each(routes)(
    'API-02 a rota %s pede o token Bearer no documento só quando o contrato exige sessão',
    (_name, def) => {
      const found = operation(def) as Operation

      if (def.auth) expect(found.security).toEqual([{ bearerAuth: [] }])
      else expect(found.security).toBeUndefined()
    },
  )

  it('API-02 o documento define o Bearer e o corpo único de erro com todos os códigos', () => {
    expect(doc.components.securitySchemes.bearerAuth).toMatchObject({ type: 'http', scheme: 'bearer' })
    expect(doc.components.schemas.ErrorBody?.properties).toHaveProperty('error')
    expect(doc.components.schemas.ErrorCode?.enum).toEqual([...ERROR_CODES])
  })

  it('API-02 o documento descreve o evento de progresso, o estado e o snapshot que os clientes trocam', () => {
    for (const name of [
      'PawnlyEvent',
      'ProgressState',
      'Snapshot',
      'GameDoc',
      'Lesson',
      'Opening',
      'Puzzle',
      'Session',
    ]) {
      expect(doc.components.schemas[name], name).toBeDefined()
    }
  })
})
