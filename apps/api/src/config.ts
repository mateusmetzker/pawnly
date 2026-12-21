import { readFileSync } from 'node:fs'

export interface GoogleConfig {
  clientId: string
  clientSecret: string
  /** Issuer OIDC. No e2e aponta para o provedor falso. */
  issuer: string
}

export interface Config {
  /** `postgres://...`, ou `pglite:` para um banco em memória (dev sem Docker; os dados somem ao parar). */
  databaseUrl: string
  port: number
  /** Origem pública da web, para montar redirecionamentos (`http://localhost` no e2e). */
  publicOrigin: string
  /** Só existe com `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`. Sem isso o login com Google fica desligado. */
  google: GoogleConfig | null
  /** Só o e2e liga: aceita issuer OIDC em http. */
  oidcAllowInsecure: boolean
  /** Pedidos por minuto de cada balde de limite de taxa (`RouteDef.rate`). */
  rateLimit: { public: number; auth: number; account: number }
  logLevel: string
  version: string
}

type Env = Record<string, string | undefined>

function positiveInt(env: Env, name: string, fallback: number): number {
  const raw = env[name]
  if (raw === undefined || raw === '') return fallback
  const value = Number(raw)
  if (!Number.isInteger(value) || value <= 0) throw new Error(`${name} precisa ser um inteiro maior que zero: "${raw}"`)
  return value
}

function flag(env: Env, name: string): boolean {
  const raw = (env[name] ?? '').toLowerCase()
  return raw === '1' || raw === 'true'
}

function packageVersion(): string {
  try {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version?: string }
    return pkg.version ?? '0.0.0'
  } catch {
    return '0.0.0'
  }
}

/** Config de teste e do gerador de OpenAPI: os defaults, sem banco. */
export function baseConfig(overrides: Partial<Config> = {}): Config {
  return {
    databaseUrl: '',
    port: 3000,
    publicOrigin: 'http://localhost',
    google: null,
    oidcAllowInsecure: false,
    rateLimit: { public: 120, auth: 20, account: 60 },
    logLevel: 'silent',
    version: packageVersion(),
    ...overrides,
  }
}

/** Lê a config do ambiente. Falha no boot, com o nome da variável, quando algo falta ou é inválido. */
export function loadConfig(env: Env): Config {
  const databaseUrl = env.DATABASE_URL
  if (!databaseUrl) throw new Error('DATABASE_URL não está definida')
  const clientId = env.GOOGLE_CLIENT_ID
  const clientSecret = env.GOOGLE_CLIENT_SECRET
  return {
    databaseUrl,
    port: positiveInt(env, 'PORT', 3000),
    publicOrigin: (env.PUBLIC_ORIGIN || 'http://localhost').replace(/\/+$/, ''),
    google:
      clientId && clientSecret
        ? { clientId, clientSecret, issuer: env.GOOGLE_ISSUER || 'https://accounts.google.com' }
        : null,
    oidcAllowInsecure: flag(env, 'OIDC_ALLOW_INSECURE'),
    rateLimit: {
      public: positiveInt(env, 'RATE_LIMIT_PUBLIC', 120),
      auth: positiveInt(env, 'RATE_LIMIT_AUTH', 20),
      account: positiveInt(env, 'RATE_LIMIT_ACCOUNT', 60),
    },
    logLevel: env.LOG_LEVEL || 'info',
    version: env.APP_VERSION || packageVersion(),
  }
}
