import { DAY_COUNTING_KINDS, GameDocSchema, type MeResponse, type ProvidersResponse, type Session } from '@pawnly/core'
import { ApiError, callApi, ROUTES } from '../api'
import { openOwnerDb, store } from '../store'
import { KV_GAME_DOC } from '../store/db'
import { syncEngine } from '../sync'
import {
  clearSession,
  currentOwner,
  ensureStoreOwner,
  GUEST_OWNER,
  getSession,
  markExpired,
  setSession,
  withoutSessionDrop,
} from './index'

/**
 * O que a pessoa faz com a conta: criar, entrar, juntar o progresso de
 * convidado, sair e excluir. As telas de `features/conta` chamam daqui; cada
 * função fala com a api e deixa a sessão, o banco local e o sync coerentes.
 */

export type Account = MeResponse['user']

/** Diz se este aparelho tem progresso feito como convidado. */
export async function hasGuestProgress(): Promise<boolean> {
  const guest = await openOwnerDb(GUEST_OWNER)
  try {
    return (await guest.allEvents()).length > 0
  } finally {
    guest.close()
  }
}

/** A partida em andamento do convidado vai junto, se a conta ainda não tem uma neste aparelho. */
async function carryGuestGame(): Promise<void> {
  if ((await store.gameDoc.load()) !== null) return
  const guest = await openOwnerDb(GUEST_OWNER)
  try {
    const game = GameDocSchema.safeParse(await guest.kvGet(KV_GAME_DOC))
    if (!game.success) return
    await store.gameDoc.save(game.data)
    await guest.kvSet(KV_GAME_DOC, null)
  } finally {
    guest.close()
  }
}

/**
 * Junta o progresso de convidado à conta da sessão (AUTH-04): os eventos vão
 * para o banco da conta como pendentes, com os mesmos ids, e daí para o
 * servidor. Repetir não duplica nada.
 */
export async function mergeGuestProgress(): Promise<void> {
  if (getSession().status === 'guest') return
  await ensureStoreOwner()
  await carryGuestGame()
  await store.adoptGuestEvents()
  syncEngine.requestSync()
}

/** Passa a usar a sessão nova. Com `merge`, o progresso de convidado entra junto. */
async function enter(session: Session, merge: boolean): Promise<{ guestProgress: boolean }> {
  const guestProgress = await hasGuestProgress()
  setSession(session)
  await ensureStoreOwner()
  // Ao criar a conta, junta sempre: uma partida começada sem nenhuma atividade concluída também vai.
  if (merge) {
    await mergeGuestProgress()
    return { guestProgress: false }
  }
  syncEngine.requestSync()
  return { guestProgress }
}

/** Cria a conta e já entra. O progresso de convidado vai sempre junto (AUTH-04). */
export async function signUp(input: { email: string; password: string; age13: true }): Promise<void> {
  const session = await callApi(ROUTES.authSignup, { body: input })
  await enter(session, true)
}

/**
 * Entra numa conta que já existe. O progresso de convidado NÃO é juntado
 * sozinho: `guestProgress` diz à tela que há o que perguntar (DA-06).
 */
export async function logIn(input: { email: string; password: string }): Promise<{ guestProgress: boolean }> {
  const session = await callApi(ROUTES.authLogin, { body: input })
  return enter(session, false)
}

const finishing = new Map<string, Promise<{ created: boolean; guestProgress: boolean }>>()

/**
 * Troca o código de uso único da volta do Google pela sessão. Conta criada
 * agora leva o progresso de convidado; conta que já existia pergunta antes.
 * O código vale uma vez: uma segunda chamada com o mesmo código (a tela
 * montada duas vezes) recebe a mesma resposta em vez de gastar o código.
 */
export function finishGoogle(code: string): Promise<{ created: boolean; guestProgress: boolean }> {
  const known = finishing.get(code)
  if (known) return known
  const run = (async () => {
    const { created, ...session } = await callApi(ROUTES.authGoogleFinish, { body: { code } })
    const entered = await enter(session, created)
    return { created, ...entered }
  })()
  finishing.set(code, run)
  // Falhou (sem rede, por exemplo): a próxima tentativa com o mesmo código vai de novo à api.
  run.catch(() => finishing.delete(code))
  return run
}

/** O endereço que começa o login com o Google. É uma navegação de página inteira, não um `fetch`. */
export function googleStartUrl(options: { age13: boolean; returnTo?: string }): string {
  const query = new URLSearchParams({ age13: options.age13 ? '1' : '0' })
  if (options.returnTo) query.set('returnTo', options.returnTo)
  return `${ROUTES.authGoogleStart.url}?${query.toString()}`
}

export function loadProviders(): Promise<ProvidersResponse> {
  return callApi(ROUTES.authProviders)
}

export async function loadAccount(): Promise<Account> {
  return (await callApi(ROUTES.me)).user
}

/** Troca a senha, ou define a primeira numa conta só do Google (DA-10). Senha atual errada não derruba a sessão. */
export async function changePassword(input: { password: string; currentPassword?: string }): Promise<void> {
  try {
    await withoutSessionDrop(() => callApi(ROUTES.mePassword, { body: input }))
  } catch (error) {
    if (error instanceof ApiError && error.code === 'invalid_token') markExpired()
    throw error
  }
}

/** O que ainda não foi enviado ao servidor neste aparelho. */
export interface PendingSummary {
  /** Atividades que contam o dia (lição, quebra-cabeça, linha de abertura, partida). */
  activities: number
  /** Todos os registros pendentes, incluindo passos de lição em andamento. */
  events: number
}

export async function pendingSummary(): Promise<PendingSummary> {
  const events = await store.listPending(Number.MAX_SAFE_INTEGER)
  return {
    activities: events.filter((event) => DAY_COUNTING_KINDS.has(event.kind)).length,
    events: events.length,
  }
}

export type LogOutResult = { done: true } | { done: false; pending: PendingSummary }

/**
 * Sai da conta neste aparelho. Antes tenta enviar o que falta. Se ainda sobrar
 * algo pendente, não sai: devolve quantas atividades seriam apagadas, para a
 * tela pedir confirmação (DA-07). Com `force`, sai e apaga o banco local.
 */
export async function logOut(options: { force?: boolean } = {}): Promise<LogOutResult> {
  if (getSession().status === 'guest') return { done: true }
  await ensureStoreOwner()
  if (!options.force) {
    if (getSession().status === 'signedIn') await syncEngine.flush()
    const pending = await pendingSummary()
    if (pending.events > 0) return { done: false, pending }
  }
  const owner = currentOwner()
  if (getSession().status === 'signedIn') {
    try {
      await withoutSessionDrop(() => callApi(ROUTES.authLogout))
    } catch {
      // Sem rede o servidor não fica sabendo: o token sai deste aparelho e vence sozinho no prazo.
    }
  }
  clearSession()
  await store.dropOwner(owner)
  return { done: true }
}

/** Exclui a conta e todo o progresso, na hora (AUTH-06), e apaga o banco local dela. */
export async function deleteAccount(): Promise<void> {
  await callApi(ROUTES.meDelete, { body: { confirm: true } })
  const owner = currentOwner()
  clearSession()
  await store.dropOwner(owner)
}
