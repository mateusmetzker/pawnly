import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type { Content } from '@pawnly/content'
import { MAX_BODY_BYTES, type Rng } from '@pawnly/core'
import Fastify, { type FastifyInstance, type FastifyPluginAsync } from 'fastify'
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod'
import type { Config } from './config'
import type { Db } from './db'
import authGuard from './plugins/auth-guard'
import errors from './plugins/errors'
import openapi from './plugins/openapi'
import rateLimits from './plugins/rate-limit'

/** Tudo o que a api usa de fora entra por aqui; nos testes cada peça é trocada. */
export interface AppDeps {
  db: Db
  content: Content
  config: Config
  clock: () => Date
  random: Rng
  /**
   * Provedor OIDC injetado pelos testes. O tipo é do módulo `auth` (S6), que
   * também monta o provedor real a partir de `config.google` quando nada é
   * injetado: o `main.ts` não constrói OIDC.
   */
  oidc?: unknown
}

export type MaintenanceTask = () => Promise<void>

declare module 'fastify' {
  interface FastifyInstance {
    deps: AppDeps
    /** Registra uma limpeza periódica (sessões vencidas, por exemplo). Roda no boot e a cada hora. */
    addMaintenanceTask(name: string, task: MaintenanceTask): void
    /** Roda todas as tarefas de manutenção agora. A falha de uma vai para o log e não impede as outras. */
    runMaintenance(): Promise<void>
    /** Roda a manutenção agora e agenda a repetição. Só o `main.ts` chama. */
    startMaintenance(intervalMs?: number): Promise<void>
  }
}

export const MAINTENANCE_INTERVAL_MS = 3_600_000

/** De onde um proxy pode falar com a api: a própria máquina e as redes privadas (a rede do Docker). */
const TRUSTED_PROXIES = ['loopback', 'linklocal', 'uniquelocal']

const MODULES_DIR = fileURLToPath(new URL('./modules', import.meta.url))

/** O log nunca leva segredo nem e-mail (N3). A URL vai sem a query, que pode trazer o código do Google. */
const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'authorization',
  'password',
  'currentPassword',
  'token',
  'code',
  'email',
  '*.authorization',
  '*.password',
  '*.currentPassword',
  '*.token',
  '*.email',
  'body.code',
  'query.code',
  '*.body.code',
  '*.query.code',
]

/** Toda pasta de `modules/` com um `routes.ts` é um módulo: entra sozinha, sem registro central. */
async function loadModules(): Promise<{ name: string; plugin: FastifyPluginAsync }[]> {
  const modules: { name: string; plugin: FastifyPluginAsync }[] = []
  const entries = readdirSync(MODULES_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
  for (const name of entries) {
    const file = ['routes.ts', 'routes.js']
      .map((base) => join(MODULES_DIR, name, base))
      .find((path) => existsSync(path))
    if (!file) continue
    const loaded = (await import(pathToFileURL(file).href)) as { default?: FastifyPluginAsync }
    if (typeof loaded.default !== 'function') {
      throw new Error(`modules/${name}/routes.ts precisa exportar um plugin Fastify como default`)
    }
    modules.push({ name, plugin: loaded.default })
  }
  return modules
}

/** Monta a api com tudo injetado. Não abre porta nem toca no banco: os testes usam `app.inject`. */
export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const { config } = deps
  const app = Fastify({
    logger:
      config.logLevel === 'silent'
        ? false
        : {
            level: config.logLevel,
            redact: { paths: REDACT_PATHS, censor: '[redacted]' },
            serializers: {
              req: (request: { method: string; url: string }) => ({
                method: request.method,
                url: request.url.split('?')[0],
              }),
            },
          },
    // A api só confia no X-Forwarded-For quando quem conecta é o proxy da própria rede (o nginx do
    // compose, que sobrescreve o cabeçalho com o IP de quem chegou). Exposta direto, ignora o cabeçalho.
    // `trustProxy: 1` não serve: o Fastify 5.12 trata número como "não confia em ninguém".
    trustProxy: TRUSTED_PROXIES,
    bodyLimit: MAX_BODY_BYTES,
    exposeHeadRoutes: false,
  })
  app.setValidatorCompiler(validatorCompiler)
  app.setSerializerCompiler(serializerCompiler)
  app.decorate('deps', deps)

  const tasks: { name: string; task: MaintenanceTask }[] = []
  let timer: NodeJS.Timeout | undefined
  app.decorate('addMaintenanceTask', (name: string, task: MaintenanceTask) => {
    tasks.push({ name, task })
  })
  app.decorate('runMaintenance', async () => {
    for (const { name, task } of tasks) {
      try {
        await task()
      } catch (error) {
        app.log.error({ err: error, task: name }, 'maintenance task failed')
      }
    }
  })
  app.decorate('startMaintenance', async (intervalMs: number = MAINTENANCE_INTERVAL_MS) => {
    await app.runMaintenance()
    if (timer) clearInterval(timer)
    timer = setInterval(() => void app.runMaintenance(), intervalMs)
    timer.unref()
  })
  app.addHook('onClose', async () => {
    if (timer) clearInterval(timer)
  })

  await app.register(errors)
  await app.register(rateLimits)
  await app.register(openapi)
  await app.register(authGuard)
  for (const { plugin } of await loadModules()) await app.register(plugin)
  return app
}
