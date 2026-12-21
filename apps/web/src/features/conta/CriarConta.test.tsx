import { act, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { currentOwner, getSession, SESSION_KEY } from '../../lib/session'
import { openOwnerDb, store } from '../../lib/store'
import { type AccountApp, renderAccountApp, stopAccountApp } from './test-app'

afterEach(() => {
  stopAccountApp()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const EMAIL = 'ana@pawnly.test'
const PASSWORD = 'tabuleiro-2026'

async function fill(app: AccountApp, data: { email?: string; password?: string; age13?: boolean }) {
  await screen.findByLabelText('E-mail')
  if (data.email) await app.user.type(screen.getByLabelText('E-mail'), data.email)
  if (data.password) await app.user.type(screen.getByLabelText(/^Senha/), data.password)
  if (data.age13) await app.user.click(screen.getByRole('switch', { name: /Tenho 13 anos ou mais/ }))
}

const submit = (app: AccountApp) => app.user.click(screen.getByRole('button', { name: 'Criar conta' }))

const signups = (app: AccountApp) => app.backend.calls.filter((call) => call.path === '/v1/auth/signup')

async function goTo(app: AccountApp, path: string) {
  await act(async () => {
    await app.router.navigate(path)
  })
}

describe('tela de criar conta', () => {
  it('AUTH-01 com e-mail válido, senha de 8 caracteres e a marca dos 13 anos, a conta é criada e a pessoa já entra', async () => {
    const app = await renderAccountApp('/app/criar-conta')
    await fill(app, { email: EMAIL, password: '12345678', age13: true })

    await submit(app)

    await waitFor(() => expect(app.path()).toBe('/app'))
    expect(app.backend.userByEmail(EMAIL)).toBeDefined()
    expect(signups(app)[0]?.body).toEqual({ email: EMAIL, password: '12345678', age13: true })
    expect(getSession()).toMatchObject({ status: 'signedIn', user: { email: EMAIL } })
    expect(JSON.parse(localStorage.getItem(SESSION_KEY) ?? '{}').user.email).toBe(EMAIL)
    // a tela da conta mostra quem entrou
    await goTo(app, '/app/conta')
    expect(await screen.findByText('Entra com e-mail e senha')).toBeVisible()
    expect(screen.getAllByText(EMAIL).length).toBeGreaterThan(0)
  })

  it('AUTH-01 senha com menos de 8 caracteres não cria a conta: a tela diz o mínimo e não chama a api', async () => {
    const app = await renderAccountApp('/app/criar-conta')
    await fill(app, { email: EMAIL, password: '1234567', age13: true })

    await submit(app)

    expect(await screen.findByRole('alert')).toHaveTextContent('A senha precisa ter pelo menos 8 caracteres.')
    expect(signups(app)).toEqual([])
    expect(getSession().status).toBe('guest')
  })

  it('AUTH-01 e-mail que não é e-mail não cria a conta', async () => {
    const app = await renderAccountApp('/app/criar-conta')
    await fill(app, { email: 'ana-sem-arroba', password: PASSWORD, age13: true })

    await submit(app)

    expect(await screen.findByRole('alert')).toHaveTextContent('Digite um e-mail válido.')
    expect(signups(app)).toEqual([])
  })

  it('AUTH-01 sem marcar "Tenho 13 anos ou mais" a conta não é criada', async () => {
    const app = await renderAccountApp('/app/criar-conta')
    await fill(app, { email: EMAIL, password: PASSWORD })
    expect(screen.getByRole('switch', { name: /Tenho 13 anos ou mais/ })).not.toBeChecked()

    await submit(app)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Para criar a conta, marque que você tem 13 anos ou mais.',
    )
    expect(signups(app)).toEqual([])
    expect(app.backend.userByEmail(EMAIL)).toBeUndefined()

    // marcando, a conta sai
    await app.user.click(screen.getByRole('switch', { name: /Tenho 13 anos ou mais/ }))
    await submit(app)
    await waitFor(() => expect(app.backend.userByEmail(EMAIL)).toBeDefined())
  })

  it('AUTH-02 e-mail já cadastrado: a tela diz "Não foi possível criar a conta com esses dados", sem confirmar o e-mail', async () => {
    const app = await renderAccountApp('/app/criar-conta', {
      server: (backend) => void backend.addUser(EMAIL, 'senha-da-dona-1'),
    })
    await fill(app, { email: EMAIL, password: PASSWORD, age13: true })

    await submit(app)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/^Não foi possível criar a conta com esses dados$/)
    // nada na tela confirma o e-mail: nem "já existe", nem "cadastrado", nem "em uso"
    expect(document.body.textContent).not.toMatch(/já exist|e-mail já|cadastrad|em uso|já está/i)
    expect(getSession().status).toBe('guest')
    expect(app.path()).toBe('/app/criar-conta')
    // a conta de quem já tinha o e-mail não mudou
    expect(app.backend.userByEmail(EMAIL)?.password).toBe('senha-da-dona-1')
  })

  it('AUTH-01 a tela avisa que ainda não há recuperação de senha por e-mail', async () => {
    await renderAccountApp('/app/criar-conta')

    expect(
      await screen.findByText('Ainda não há recuperação de senha por e-mail. Guarde a sua senha em um lugar seguro.'),
    ).toBeVisible()
  })

  it('AUTH-01 o Google só aparece quando a api diz que está ligado, e só cria conta com os 13 anos marcados', async () => {
    const off = await renderAccountApp('/app/criar-conta')
    await screen.findByLabelText('E-mail')
    await waitFor(() => expect(off.backend.calls.some((call) => call.path === '/v1/auth/providers')).toBe(true))
    expect(screen.queryByText('Criar conta com Google')).not.toBeInTheDocument()
    off.unmount()
    stopAccountApp()

    const app = await renderAccountApp('/app/criar-conta', {
      server: (backend) => {
        backend.google = true
      },
    })
    // sem a marca, o Google não leva a lugar nenhum e a tela diz por quê
    await app.user.click(await screen.findByRole('button', { name: 'Criar conta com Google' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Para criar a conta, marque que você tem 13 anos ou mais.',
    )
    expect(screen.queryByRole('link', { name: 'Criar conta com Google' })).not.toBeInTheDocument()

    await app.user.click(screen.getByRole('switch', { name: /Tenho 13 anos ou mais/ }))
    expect(screen.getByRole('link', { name: 'Criar conta com Google' })).toHaveAttribute(
      'href',
      '/v1/auth/google/start?age13=1&returnTo=%2Fapp',
    )
  })

  it('AUTH-01 da tela de criar conta a pessoa chega à de entrar', async () => {
    const app = await renderAccountApp('/app/criar-conta')

    await app.user.click(await screen.findByRole('link', { name: 'Entrar' }))

    expect(app.path()).toBe('/app/entrar')
  })
})

describe('convidado com progresso que cria conta', () => {
  const guestSeed = async (guestStore: typeof store) => {
    await guestStore.appendEvent('lesson.step_done', { lessonId: 'o-peao', step: 0 })
    await guestStore.appendEvent('lesson.completed', { lessonId: 'o-peao' })
  }

  it('AUTH-04 a tela avisa que o progresso de convidado vai junto', async () => {
    await renderAccountApp('/app/criar-conta', { guestSeed })

    expect(
      await screen.findByText('O progresso que você já fez como convidado neste aparelho vai junto para a conta.'),
    ).toBeVisible()
  })

  it('AUTH-04 sem progresso de convidado, o aviso não aparece', async () => {
    await renderAccountApp('/app/criar-conta')
    await screen.findByLabelText('E-mail')

    expect(screen.queryByText(/vai junto para a conta/)).not.toBeInTheDocument()
  })

  it('AUTH-04 ao criar a conta, o progresso de convidado continua na tela e passa para a conta, sem pergunta', async () => {
    const app = await renderAccountApp('/app/criar-conta', { guestSeed })
    await fill(app, { email: EMAIL, password: PASSWORD, age13: true })

    await submit(app)

    await waitFor(() => expect(app.path()).toBe('/app'))
    expect(screen.queryByText('Juntar o progresso de convidado?')).not.toBeInTheDocument()
    // a lição e o dia feitos como convidado seguem contando, agora na conta
    expect(await screen.findByTestId('streak-count')).toHaveTextContent('1')
    expect(await screen.findByRole('link', { name: /Começar a lição 2/ })).toBeVisible()
    // e chegam ao servidor, com os mesmos eventos (nada duplicado)
    await waitFor(() => expect(app.backend.userByEmail(EMAIL)?.events.size).toBe(2), { timeout: 5000 })
    await waitFor(() => expect(store.getStatus().pending).toBe(0))
    expect(store.getStatus().owner).toBe(currentOwner())
    expect(store.getSnapshot().lessons.done).toBe(1)
    expect(store.getSnapshot().streak.current).toBe(1)
    const guest = await openOwnerDb('guest')
    expect(await guest.allEvents()).toEqual([])
    guest.close()
  })

  it('AUTH-04 criar a conta sem rede para o envio não perde o progresso: ele fica pendente na conta e vai depois', async () => {
    const app = await renderAccountApp('/app/criar-conta', {
      guestSeed,
      server: (backend) => backend.failNext('/v1/sync', 503, 'unavailable', 2),
    })
    await fill(app, { email: EMAIL, password: PASSWORD, age13: true })

    await submit(app)

    await waitFor(() => expect(app.path()).toBe('/app'))
    expect(await screen.findByTestId('streak-count')).toHaveTextContent('1')
    await waitFor(() => expect(store.getStatus().pending).toBe(2))
    // o motor tenta de novo sozinho (2 s depois da primeira falha) e o progresso chega
    await waitFor(() => expect(app.backend.userByEmail(EMAIL)?.events.size).toBe(2), { timeout: 12_000 })
    expect(screen.getByTestId('streak-count')).toHaveTextContent('1')
  })
})

describe('partida de convidado ao criar a conta', () => {
  it('AUTH-04 a partida começada como convidado, sem atividade concluída, vai junto para a conta', async () => {
    const game = {
      gameId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      status: 'in_progress' as const,
      level: 1,
      humanColor: 'white' as const,
      allowTakeback: true,
      moves: ['e2e4'],
      updatedAt: '2026-12-20T15:00:00.000Z',
    }
    const app = await renderAccountApp('/app/criar-conta', { guestSeed: (guest) => guest.gameDoc.save(game) })
    await fill(app, { email: EMAIL, password: PASSWORD, age13: true })

    await submit(app)

    await waitFor(() => expect(app.path()).toBe('/app'))
    await waitFor(async () => expect(await store.gameDoc.load()).toEqual(game))
    const guest = await openOwnerDb('guest')
    try {
      expect(await guest.kvGet('gameDoc')).toBeNull()
    } finally {
      guest.close()
    }
  })
})
