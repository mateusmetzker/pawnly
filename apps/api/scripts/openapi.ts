// Regenera `openapi/pawnly-v1.json` a partir do contrato (`npm run openapi`).
// Um teste da api falha se o arquivo commitado diferir do que sai daqui.
import { writeFileSync } from 'node:fs'
import { buildOpenApiDocument, OPENAPI_FILE } from '../src/openapi-document'

const text = await buildOpenApiDocument()
writeFileSync(OPENAPI_FILE, text)
console.log(`openapi: ${OPENAPI_FILE} (${text.length} bytes)`)
