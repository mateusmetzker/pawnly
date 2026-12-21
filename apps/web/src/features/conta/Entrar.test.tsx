import { newEvent, type PawnlyEvent, seededRng } from '@pawnly/core'
import { act, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getSession, SESSION_KEY } from '../../lib/session'
import { openOwnerDb, store } from '../../lib/store'
import { type AccountApp, goOffline, renderAccountApp, stopAccountApp, syncSettled } from './test-app'

afterEach(() => {
  stopAccountApp()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const EMAIL = 'ana@pawnly.test'
const PASSWORD = 'tabuleiro-2026'
const rng = seededRng(7)

/** Um evento como o que outro aparelho da conta teria enviado. */
function done(lessonId: string, daysAgo = 0): PawnlyEvent {
  return newEvent(
    'lesson.completed',
    { lessonId },
    { now: Date.now() - daysAgo * 86_400_000, tz: 'America/Sao_Paulo', random: rng },
  )
}

async function fillAndSubmit(app: AccountApp, email: string, password: string) {
  await app.user.type(await screen.findByLabelText('E-mail'), email)
  await app.user.type(screen.getByLabelText('Senha'), password)
  await app.user.click(screen.getByRole('button', { name: 'Entrar' }))
}

async function goTo(app: AccountApp, path: string) {
  await act(async () => {
    await app.router.navigate(path)
  })
}

describe('tela de entrar', () => {
  it('AUTH-03 com e-mail e senha certos a pessoa entra e vê o progresso que a conta já tinha', async () => {
    const app = await renderAccountApp('/app/entrar', {
      server: (backend) => {
        const user = backend.addUser(EMAIL, PASSWORD)
        backend.addEvents(user, [done('o-peao', 1), done('o-cavalo')])
      },
    })

    await fillAndSubmit(app, EMAIL, PASSWORD)

    await waitFor(() => expect(app.path()).toBe('/app'))
    expect(getSession()).toMatchObject({ status: 'signedIn', user: { email: EMAIL } })
    // o progresso feito em outro aparelho aparece aqui: dois dias seguidos, duas lições
    await waitFor(() => expect(screen.getByTestId('streak-count')).toHaveTextContent('2'), { timeout: 5000 })
    await goTo(app, '/app/progresso')
    expect(await screen.findByTestId('progress-lessons')).toHaveTextContent('2 de 3')
  })

  it.each([
    ['a senha está errada', EMAIL, 'senha-errada-1'],
    ['o e-mail não tem conta', 'ninguem@pawnly.test', PASSWORD],
  ])(
    'AUTH-03 quando %s a tela diz "E-mail ou senha incorretos", sem dizer qual dos dois',
    async (_case, email, password) => {
      const app = await renderAccountApp('/app/entrar', { server: (backend) => void backend.addUser(EMAIL, PASSWORD) })

      await fillAndSubmit(app, email, password)

      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent(/^E-mail ou senha incorretos$/)
      expect(getSession().status).toBe('guest')
      expect(localStorage.getItem(SESSION_KEY)).toBeNull()
      expect(app.path()).toBe('/app/entrar')
      // o que a pessoa digitou no e-mail continua no campo para ela corrigir
      expect(screen.getByLabelText('E-mail')).toHaveValue(email)
    },
  )

  it('AUTH-03 sem e-mail ou sem senha a tela pede os dois e não chama a api', async () => {
    const app = await renderAccountApp('/app/entrar')

    await app.user.click(await screen.findByRole('button', { name: 'Entrar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Digite o e-mail e a senha.')
    expect(app.backend.calls.filter((call) => call.path === '/v1/auth/login')).toEqual([])
  })

  it('AUTH-07 conta bloqueada por muitas tentativas: a tela diz em quantos minutos tentar de novo', async () => {
    const app = await renderAccountApp('/app/entrar', {
      server: (backend) => {
        backend.addUser(EMAIL, PASSWORD)
        backend.failNext('/v1/auth/login', 429, 'too_many_attempts', 1, { retryAfterSec: 840 })
      },
    })

    await fillAndSubmit(app, EMAIL, PASSWORD)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Muitas tentativas de entrar. Tente de novo em 14 minutos.',
    )
    expect(getSession().status).toBe('guest')
  })

  it('AUTH-03 sem conexão, a tela avisa e a pessoa continua onde estava', async () => {
    const app = await renderAccountApp('/app/entrar', {
      server: (backend) => {
        backend.addUser(EMAIL, PASSWORD)
        backend.failNext('/v1/auth/login', 503, 'unavailable')
      },
    })

    await fillAndSubmit(app, EMAIL, PASSWORD)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Sem conexão com o servidor. Confira a internet e tente de novo.',
    )
    expect(app.path()).toBe('/app/entrar')
  })

  it('PWA-04 offline, o botão de entrar fica desligado e a tela diz que precisa de internet', async () => {
    const app = await renderAccountApp('/app/entrar')
    await screen.findByLabelText('E-mail')

    act(() => goOffline(app.backend))

    expect(screen.getByRole('button', { name: 'Entrar' })).toBeDisabled()
    expect(screen.getAllByText(/Precisa de internet/).length).toBeGreaterThan(0)
    // os campos continuam funcionando
    expect(screen.getByLabelText('E-mail')).toBeEnabled()
  })

  it('AUTH-01 o botão do Google só aparece quando a api diz que o Google está ligado', async () => {
    const off = await renderAccountApp('/app/entrar')
    await screen.findByLabelText('E-mail')
    await waitFor(() => expect(off.backend.calls.some((call) => call.path === '/v1/auth/providers')).toBe(true))
    expect(screen.queryByRole('link', { name: 'Entrar com Google' })).not.toBeInTheDocument()
    off.unmount()
    stopAccountApp()

    await renderAccountApp('/app/entrar', {
      server: (backend) => {
        backend.google = true
      },
    })
    const link = await screen.findByRole('link', { name: 'Entrar com Google' })
    // começa na api, que manda ao provedor; entrar não cria conta (age13=0)
    expect(link).toHaveAttribute('href', '/v1/auth/google/start?age13=0&returnTo=%2Fapp')
  })

  it.each([
    ['google', 'Não deu para entrar com o Google agora. Tente de novo.'],
    [
      'sem_conta',
      'Não há conta do Pawnly para esse e-mail do Google. Crie a conta primeiro, marcando que tem 13 anos ou mais.',
    ],
    [
      'email_nao_verificado',
      'O Google não confirmou esse e-mail. Use um e-mail verificado ou entre com e-mail e senha.',
    ],
  ])('AUTH-01 a volta do Google com erro=%s mostra o motivo em texto', async (code, text) => {
    await renderAccountApp(`/app/entrar?erro=${code}`)

    expect(await screen.findByRole('alert')).toHaveTextContent(text)
  })

  it('AUTH-01 erro desconhecido na URL não vira texto na tela', async () => {
    await renderAccountApp('/app/entrar?erro=%3Cscript%3E')
    await screen.findByLabelText('E-mail')

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('AUTH-01 da tela de entrar a pessoa chega à de criar conta', async () => {
    const app = await renderAccountApp('/app/entrar')

    await app.user.click(await screen.findByRole('link', { name: 'Criar conta' }))

    expect(app.path()).toBe('/app/criar-conta')
  })

  it('AUTH-05 quem já está na conta e abre a tela de entrar vai para a tela da conta', async () => {
    const app = await renderAccountApp('/app/entrar', { signedInAs: (backend) => backend.addUser(EMAIL, PASSWORD) })

    await waitFor(() => expect(app.path()).toBe('/app/conta'))
  })
})

describe('sessão expirada', () => {
  it('API-03 com a sessão expirada, a tela de entrar avisa e já traz o e-mail da conta', async () => {
    const app = await renderAccountApp('/app/conta', {
      signedInAs: (backend) => backend.addUser(EMAIL, PASSWORD),
      seed: async (seedStore) => {
        await seedStore.appendEvent('lesson.completed', { lessonId: 'o-peao' })
      },
      server: (backend) => {
        // o servidor não reconhece mais nenhum token
        backend.failNext('/v1/sync', 401, 'invalid_token', 99)
        backend.failNext('/v1/me', 401, 'invalid_token', 99)
      },
    })

    expect(
      await screen.findByText(/Sua sessão expirou\. O que você fez neste aparelho continua guardado/),
    ).toBeVisible()
    expect(getSession().status).toBe('expired')
    // nada foi apagado: a atividade continua no aparelho, à espera
    expect(store.getStatus().pending).toBe(1)

    await app.user.click(screen.getByRole('link', { name: 'Entrar de novo' }))
    expect(app.path()).toBe('/app/entrar')
    expect(await screen.findByText(/Sua sessão expirou\. Entre de novo para voltar a sincronizar/)).toBeVisible()
    expect(screen.getByLabelText('E-mail')).toHaveValue(EMAIL)
  })

  it('PRG-06 entrando de novo na mesma conta, o que ficou no aparelho é enviado e não se perde', async () => {
    const app = await renderAccountApp('/app', {
      signedInAs: (backend) => backend.addUser(EMAIL, PASSWORD),
      seed: async (seedStore) => {
        await seedStore.appendEvent('lesson.completed', { lessonId: 'o-peao' })
      },
      server: (backend) => backend.failNext('/v1/sync', 401, 'invalid_token', 1),
    })
    await waitFor(() => expect(getSession().status).toBe('expired'), { timeout: 5000 })
    expect(app.backend.userByEmail(EMAIL)?.events.size).toBe(0)
    await goTo(app, '/app/entrar')

    await app.user.type(await screen.findByLabelText('Senha'), PASSWORD)
    await app.user.click(screen.getByRole('button', { name: 'Entrar' }))

    await waitFor(() => expect(app.backend.userByEmail(EMAIL)?.events.size).toBe(1), { timeout: 5000 })
    await waitFor(() => expect(store.getStatus().pending).toBe(0))
    expect(store.getSnapshot().lessons.done).toBe(1)
  })
})

describe('entrar numa conta que já existe com progresso de convidado no aparelho', () => {
  const options = {
    server: (backend: AccountApp['backend']) => {
      const user = backend.addUser(EMAIL, PASSWORD)
      backend.addEvents(user, [done('o-peao')])
    },
    guestSeed: async (guestStore: typeof store) => {
      await guestStore.appendEvent('lesson.completed', { lessonId: 'o-cavalo' })
    },
  }

  it('AUTH-04 a tela pergunta se junta o progresso de convidado, e nada é enviado antes da resposta', async () => {
    const app = await renderAccountApp('/app/entrar', options)

    await fillAndSubmit(app, EMAIL, PASSWORD)

    expect(await screen.findByRole('heading', { name: 'Juntar o progresso de convidado?' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Juntar à minha conta' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Agora não' })).toBeVisible()
    await syncSettled()
    // só o que a conta já tinha está no servidor
    expect(app.backend.userByEmail(EMAIL)?.events.size).toBe(1)
  })

  it('AUTH-04 escolhendo juntar, o progresso de convidado passa para a conta e chega ao servidor', async () => {
    const app = await renderAccountApp('/app/entrar', options)
    await fillAndSubmit(app, EMAIL, PASSWORD)

    await app.user.click(await screen.findByRole('button', { name: 'Juntar à minha conta' }))

    await waitFor(() => expect(app.path()).toBe('/app'))
    await waitFor(() => expect(app.backend.userByEmail(EMAIL)?.events.size).toBe(2), { timeout: 5000 })
    await goTo(app, '/app/progresso')
    await waitFor(() => expect(screen.getByTestId('progress-lessons')).toHaveTextContent('2 de 3'))
    // o banco de convidado ficou vazio: o progresso mudou de lugar, não foi copiado
    const guest = await openOwnerDb('guest')
    expect(await guest.allEvents()).toEqual([])
    guest.close()
  })

  it('AUTH-04 escolhendo "Agora não", a conta mostra só o que é dela e o progresso de convidado fica no aparelho', async () => {
    const app = await renderAccountApp('/app/entrar', options)
    await fillAndSubmit(app, EMAIL, PASSWORD)

    await app.user.click(await screen.findByRole('button', { name: 'Agora não' }))

    await waitFor(() => expect(app.path()).toBe('/app'))
    await syncSettled()
    await goTo(app, '/app/progresso')
    await waitFor(() => expect(screen.getByTestId('progress-lessons')).toHaveTextContent('1 de 3'))
    expect(app.backend.userByEmail(EMAIL)?.events.size).toBe(1)
    const guest = await openOwnerDb('guest')
    expect((await guest.allEvents()).map((event) => event.payload)).toEqual([{ lessonId: 'o-cavalo' }])
    guest.close()
  })
})
