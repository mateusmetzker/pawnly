import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { currentOwner, getSession, SESSION_KEY } from '../../lib/session'
import { dbName, store } from '../../lib/store'
import type { FakeBackend } from '../../lib/sync/test-backend'
import { type AccountApp, goOffline, renderAccountApp, stopAccountApp, syncSettled } from './test-app'

afterEach(() => {
  stopAccountApp()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const EMAIL = 'ana@pawnly.test'
const PASSWORD = 'tabuleiro-2026'

const asAna = (backend: FakeBackend) => backend.addUser(EMAIL, PASSWORD)

/** Os bancos que existem neste aparelho. */
async function localDatabases(): Promise<string[]> {
  return (await indexedDB.databases()).map((database) => database.name ?? '')
}

const logoutCalls = (app: AccountApp) => app.backend.calls.filter((call) => call.path === '/v1/auth/logout')

describe('tela da conta: convidado', () => {
  it('MAS-08 quem não tem conta vê o Pip, o porquê e os caminhos para criar conta e entrar', async () => {
    const app = await renderAccountApp('/app/conta')

    const sentence = await screen.findByText('Como convidado, o seu progresso fica guardado só neste aparelho.')
    expect(sentence.closest('[role="status"]')).not.toBeNull()
    for (const drawing of document.querySelectorAll('svg.pip')) expect(drawing).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/app/entrar')

    await app.user.click(screen.getByRole('link', { name: 'Criar conta' }))
    expect(app.path()).toBe('/app/criar-conta')
  })

  it('AUTH-01 a tela de ajustes leva à conta', async () => {
    const app = await renderAccountApp('/app/ajustes')

    await app.user.click(await screen.findByRole('link', { name: 'Conta' }))

    expect(app.path()).toBe('/app/conta')
  })
})

describe('tela da conta: quem está na sessão', () => {
  it('AUTH-05 mostra o e-mail e os dados da conta da sessão, vindos de /v1/me', async () => {
    await renderAccountApp('/app/conta', {
      signedInAs: asAna,
      server: (backend) => void backend.addUser('bia@pawnly.test', 'outra-senha-1'),
    })

    expect(await screen.findByText('Entra com e-mail e senha')).toBeVisible()
    expect(screen.getByText(/^Conta criada em \d{1,2} de \p{L}+ de \d{4}$/u)).toBeVisible()
    expect(screen.getAllByText(EMAIL).length).toBeGreaterThan(0)
    // nada da outra conta aparece
    expect(document.body.textContent).not.toContain('bia@pawnly.test')
  })

  it('UI-08 se os dados da conta não carregam, a tela oferece "Tentar de novo" e carrega na segunda vez', async () => {
    const app = await renderAccountApp('/app/conta', {
      signedInAs: asAna,
      server: (backend) => backend.failNext('/v1/me', 503, 'unavailable'),
    })

    await app.user.click(await screen.findByRole('button', { name: 'Tentar de novo' }))

    expect(await screen.findByText('Entra com e-mail e senha')).toBeVisible()
  })

  it('PRG-06 com tudo enviado, a conta diz que o progresso está guardado nela', async () => {
    await renderAccountApp('/app/conta', {
      signedInAs: asAna,
      seed: async (seedStore) => {
        await seedStore.appendEvent('lesson.completed', { lessonId: 'o-peao' })
      },
    })

    expect(await screen.findByText('Tudo enviado. O seu progresso está guardado na conta.')).toBeVisible()
  })

  it('PRG-06 sem conexão com o servidor, a conta diz quantos registros esperam para ser enviados', async () => {
    await renderAccountApp('/app/conta', {
      signedInAs: asAna,
      server: (backend) => backend.failNext('/v1/sync', 503, 'unavailable', 99),
      seed: async (seedStore) => {
        await seedStore.appendEvent('lesson.completed', { lessonId: 'o-peao' })
        await seedStore.appendEvent('lesson.completed', { lessonId: 'o-cavalo' })
      },
    })

    expect(await screen.findByText('2 registros esperando a conexão para serem enviados.')).toBeVisible()
  })
})

describe('sair da conta', () => {
  it('AUTH-05 com tudo enviado, sair encerra a sessão, apaga o banco local da conta e volta a ser convidado', async () => {
    const app = await renderAccountApp('/app/conta', {
      signedInAs: asAna,
      seed: async (seedStore) => {
        await seedStore.appendEvent('lesson.completed', { lessonId: 'o-peao' })
      },
    })
    const owner = currentOwner()
    const token = JSON.parse(localStorage.getItem(SESSION_KEY) ?? '{}').token as string

    await app.user.click(await screen.findByRole('button', { name: 'Sair da conta' }))

    expect(await screen.findByText('Você saiu da conta neste aparelho.')).toBeVisible()
    // antes de sair, o que faltava foi enviado: nada se perdeu
    expect(app.backend.userByEmail(EMAIL)?.events.size).toBe(1)
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    // a sessão acabou aqui e no servidor
    expect(getSession()).toEqual({ status: 'guest' })
    expect(localStorage.getItem(SESSION_KEY)).toBeNull()
    expect(logoutCalls(app).map((call) => call.token)).toEqual([token])
    // e nada da conta fica no aparelho
    expect(await localDatabases()).not.toContain(dbName(owner))
    expect(store.getStatus().owner).toBe('guest')
    expect(store.getSnapshot().lessons.done).toBe(0)
    expect(store.getSnapshot().streak.current).toBe(0)
  })

  it('PRG-06 sem rede e com atividades não enviadas, sair avisa quantas seriam apagadas e pede confirmação', async () => {
    const app = await renderAccountApp('/app/conta', {
      signedInAs: asAna,
      server: (backend) => backend.failNext('/v1/sync', 503, 'unavailable', 99),
      seed: async (seedStore) => {
        await seedStore.appendEvent('lesson.step_done', { lessonId: 'o-peao', step: 0 })
        await seedStore.appendEvent('lesson.completed', { lessonId: 'o-peao' })
        await seedStore.appendEvent('lesson.completed', { lessonId: 'o-cavalo' })
      },
    })
    await syncSettled()
    goOffline(app.backend)

    await app.user.click(await screen.findByRole('button', { name: 'Sair da conta' }))

    const dialog = await screen.findByRole('alertdialog', { name: 'Sair sem enviar?' })
    expect(dialog).toHaveTextContent(
      '2 atividades feitas neste aparelho ainda não foram enviadas. Se você sair agora, elas serão apagadas daqui.',
    )
    // enquanto a pessoa não confirma, nada é apagado
    expect(getSession().status).toBe('signedIn')
    expect(store.getStatus().pending).toBe(3)
    expect(logoutCalls(app)).toEqual([])
  })

  it('PRG-06 escolhendo continuar na conta, a pessoa segue dentro e as atividades ficam no aparelho', async () => {
    const app = await renderAccountApp('/app/conta', {
      signedInAs: asAna,
      server: (backend) => backend.failNext('/v1/sync', 503, 'unavailable', 99),
      seed: async (seedStore) => {
        await seedStore.appendEvent('lesson.completed', { lessonId: 'o-peao' })
      },
    })
    await syncSettled()
    await app.user.click(await screen.findByRole('button', { name: 'Sair da conta' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Sair sem enviar?' })
    expect(dialog).toHaveTextContent('1 atividade feita neste aparelho ainda não foi enviada.')

    await app.user.click(within(dialog).getByRole('button', { name: 'Continuar na conta' }))

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(getSession().status).toBe('signedIn')
    expect(store.getStatus().pending).toBe(1)
    expect(store.getSnapshot().lessons.done).toBe(1)
  })

  it('PRG-06 escolhendo sair mesmo assim, a pessoa sai e o banco local da conta é apagado', async () => {
    const app = await renderAccountApp('/app/conta', {
      signedInAs: asAna,
      server: (backend) => backend.failNext('/v1/sync', 503, 'unavailable', 99),
      seed: async (seedStore) => {
        await seedStore.appendEvent('lesson.completed', { lessonId: 'o-peao' })
      },
    })
    const owner = currentOwner()
    await syncSettled()
    await app.user.click(await screen.findByRole('button', { name: 'Sair da conta' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Sair sem enviar?' })

    await app.user.click(within(dialog).getByRole('button', { name: 'Sair mesmo assim' }))

    expect(await screen.findByText('Você saiu da conta neste aparelho.')).toBeVisible()
    expect(getSession()).toEqual({ status: 'guest' })
    expect(await localDatabases()).not.toContain(dbName(owner))
    expect(store.getSnapshot().lessons.done).toBe(0)
  })

  it('PRG-06 só com passos de lição pendentes, o aviso fala dos passos em vez de contar atividades', async () => {
    const app = await renderAccountApp('/app/conta', {
      signedInAs: asAna,
      server: (backend) => backend.failNext('/v1/sync', 503, 'unavailable', 99),
      seed: async (seedStore) => {
        await seedStore.appendEvent('lesson.step_done', { lessonId: 'o-peao', step: 0 })
      },
    })
    await syncSettled()

    await app.user.click(await screen.findByRole('button', { name: 'Sair da conta' }))

    expect(await screen.findByRole('alertdialog')).toHaveTextContent(
      'Há passos de lição feitos neste aparelho que ainda não foram enviados.',
    )
  })

  it('PRG-06 com a sessão expirada e atividades no aparelho, sair também pede confirmação antes de apagar', async () => {
    const app = await renderAccountApp('/app/conta', {
      signedInAs: asAna,
      server: (backend) => {
        backend.failNext('/v1/sync', 401, 'invalid_token', 99)
        backend.failNext('/v1/me', 401, 'invalid_token', 99)
      },
      seed: async (seedStore) => {
        await seedStore.appendEvent('lesson.completed', { lessonId: 'o-peao' })
      },
    })
    await screen.findByText(/Sua sessão expirou/)

    await app.user.click(screen.getByRole('button', { name: 'Sair da conta' }))

    expect(await screen.findByRole('alertdialog', { name: 'Sair sem enviar?' })).toHaveTextContent(
      '1 atividade feita neste aparelho ainda não foi enviada.',
    )
    expect(getSession().status).toBe('expired')
    expect(store.getStatus().pending).toBe(1)
  })
})

describe('excluir a conta', () => {
  const withProgress = {
    signedInAs: asAna,
    seed: async (seedStore: typeof store) => {
      await seedStore.appendEvent('lesson.completed', { lessonId: 'o-peao' })
    },
  }

  it('AUTH-06 pedir para excluir abre a confirmação, e nada é apagado antes dela', async () => {
    const app = await renderAccountApp('/app/conta', withProgress)

    await app.user.click(await screen.findByRole('button', { name: 'Excluir a conta' }))

    const dialog = await screen.findByRole('alertdialog', { name: 'Excluir a conta?' })
    expect(dialog).toHaveTextContent(
      'A conta e todo o progresso guardado nela são apagados na hora, neste e nos outros aparelhos. Não dá para desfazer.',
    )
    expect(app.backend.userByEmail(EMAIL)).toBeDefined()
    expect(app.backend.calls.filter((call) => call.method === 'DELETE')).toEqual([])
  })

  it('AUTH-06 desistindo na confirmação, a conta e o progresso continuam como estavam', async () => {
    const app = await renderAccountApp('/app/conta', withProgress)
    await app.user.click(await screen.findByRole('button', { name: 'Excluir a conta' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Excluir a conta?' })

    await app.user.click(within(dialog).getByRole('button', { name: 'Manter a conta' }))

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(app.backend.userByEmail(EMAIL)).toBeDefined()
    expect(getSession().status).toBe('signedIn')
    expect(store.getSnapshot().lessons.done).toBe(1)
  })

  it('AUTH-06 confirmando, a conta e o progresso somem do servidor e do aparelho', async () => {
    const app = await renderAccountApp('/app/conta', withProgress)
    const owner = currentOwner()
    await waitFor(() => expect(app.backend.userByEmail(EMAIL)?.events.size).toBe(1), { timeout: 5000 })
    await app.user.click(await screen.findByRole('button', { name: 'Excluir a conta' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Excluir a conta?' })

    await app.user.click(within(dialog).getByRole('button', { name: 'Excluir a conta e o progresso' }))

    expect(await screen.findByText('A conta e todo o progresso dela foram excluídos.')).toBeVisible()
    const removal = app.backend.calls.find((call) => call.method === 'DELETE' && call.path === '/v1/me')
    expect(removal?.body).toEqual({ confirm: true })
    expect(app.backend.userByEmail(EMAIL)).toBeUndefined()
    expect(getSession()).toEqual({ status: 'guest' })
    expect(localStorage.getItem(SESSION_KEY)).toBeNull()
    expect(await localDatabases()).not.toContain(dbName(owner))
    expect(store.getSnapshot().lessons.done).toBe(0)
  })

  it('AUTH-06 se a exclusão falha, a tela avisa e a conta continua aberta', async () => {
    const app = await renderAccountApp('/app/conta', withProgress)
    await app.user.click(await screen.findByRole('button', { name: 'Excluir a conta' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Excluir a conta?' })
    app.backend.failNext('/v1/me', 503, 'unavailable')

    await app.user.click(within(dialog).getByRole('button', { name: 'Excluir a conta e o progresso' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Sem conexão com o servidor.')
    expect(app.backend.userByEmail(EMAIL)).toBeDefined()
    expect(getSession().status).toBe('signedIn')
    expect(store.getSnapshot().lessons.done).toBe(1)
  })
})

describe('senha da conta', () => {
  it('AUTH-05 com a senha atual certa, a pessoa troca a senha e continua na conta', async () => {
    const app = await renderAccountApp('/app/conta', { signedInAs: asAna })

    await app.user.type(await screen.findByLabelText('Senha atual'), PASSWORD)
    await app.user.type(screen.getByLabelText(/^Nova senha/), 'senha-nova-2026')
    await app.user.click(screen.getByRole('button', { name: 'Trocar a senha' }))

    expect(await screen.findByText('Senha salva. As outras sessões desta conta foram encerradas.')).toBeVisible()
    expect(app.backend.userByEmail(EMAIL)?.password).toBe('senha-nova-2026')
    expect(getSession().status).toBe('signedIn')
  })

  it('AUTH-03 com a senha atual errada, a tela diz que ela não confere, a senha não muda e a sessão segue aberta', async () => {
    const app = await renderAccountApp('/app/conta', { signedInAs: asAna })

    await app.user.type(await screen.findByLabelText('Senha atual'), 'nao-e-a-senha')
    await app.user.type(screen.getByLabelText(/^Nova senha/), 'senha-nova-2026')
    await app.user.click(screen.getByRole('button', { name: 'Trocar a senha' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('A senha atual não confere.')
    expect(app.backend.userByEmail(EMAIL)?.password).toBe(PASSWORD)
    expect(getSession().status).toBe('signedIn')
  })

  it('AUTH-01 senha nova com menos de 8 caracteres é recusada na tela, sem chamar a api', async () => {
    const app = await renderAccountApp('/app/conta', { signedInAs: asAna })

    await app.user.type(await screen.findByLabelText('Senha atual'), PASSWORD)
    await app.user.type(screen.getByLabelText(/^Nova senha/), 'curta')
    await app.user.click(screen.getByRole('button', { name: 'Trocar a senha' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('A senha precisa ter pelo menos 8 caracteres.')
    expect(app.backend.calls.filter((call) => call.path === '/v1/me/password')).toEqual([])
  })

  it('AUTH-01 conta que só entra pelo Google define a primeira senha sem senha atual', async () => {
    const app = await renderAccountApp('/app/conta', {
      signedInAs: (backend) => backend.addUser(EMAIL, null),
    })

    expect(await screen.findByText('Entra com Google')).toBeVisible()
    expect(screen.queryByLabelText('Senha atual')).not.toBeInTheDocument()
    await app.user.type(screen.getByLabelText(/^Nova senha/), 'primeira-senha-1')
    await app.user.click(screen.getByRole('button', { name: 'Definir uma senha' }))

    expect(await screen.findByText('Entra com Google ou com e-mail e senha')).toBeVisible()
    expect(app.backend.userByEmail(EMAIL)?.password).toBe('primeira-senha-1')
    // agora que há senha, trocar pede a atual
    expect(await screen.findByLabelText('Senha atual')).toBeVisible()
  })
})
