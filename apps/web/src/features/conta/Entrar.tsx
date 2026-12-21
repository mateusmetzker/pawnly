import './conta.css'
import { LoginBodySchema } from '@pawnly/core'
import { type FormEvent, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router'
import { t } from '../../lib/i18n'
import { useSession } from '../../lib/session'
import { googleStartUrl, logIn } from '../../lib/session/account'
import { Button, Card, Feedback, IconSquare, NeedsNetwork, PageHeader, PipSay, UiLink } from '../../ui'
import { errorText, googleErrorText } from './errors'
import { JuntarProgresso } from './JuntarProgresso'
import { Field, FormError, useGoogleEnabled } from './parts'

const AFTER = '/app'

/**
 * Entrar com e-mail e senha, ou com o Google quando a api diz que está ligado
 * (DA-21). E-mail ou senha errados têm sempre a mesma frase (AUTH-03).
 */
export function Entrar() {
  const session = useSession()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const google = useGoogleEnabled()
  // Quem já chega com a conta aberta não tem o que fazer aqui.
  const [alreadyIn] = useState(session.status === 'signedIn')
  const [email, setEmail] = useState(session.status === 'expired' ? (session.user?.email ?? '') : '')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(googleErrorText(params.get('erro')))
  const [asking, setAsking] = useState(false)

  const done = () => navigate(AFTER, { replace: true })

  async function submit(event: FormEvent) {
    event.preventDefault()
    const checked = LoginBodySchema.safeParse({ email: email.trim(), password })
    if (!checked.success) {
      setError(t('conta.erro.preencha'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      const { guestProgress } = await logIn(checked.data)
      if (guestProgress) setAsking(true)
      else done()
    } catch (failure) {
      setError(errorText(failure))
    } finally {
      setBusy(false)
    }
  }

  if (alreadyIn) return <Navigate to="/app/conta" replace />

  const header = (
    <PageHeader
      title={t('conta.entrar.title')}
      subtitle={t('conta.entrar.subtitle')}
      lead={<IconSquare icon="user" />}
    />
  )
  if (asking) {
    return (
      <>
        {header}
        <JuntarProgresso onDone={done} />
      </>
    )
  }

  return (
    <>
      {header}
      {session.status === 'expired' ? (
        <Feedback tone="info" icon="clock" role="status">
          {t('conta.entrar.expirada')}
        </Feedback>
      ) : (
        <PipSay mood="feliz">{t('conta.entrar.pip')}</PipSay>
      )}
      <Card className="conta-card idlg">
        <form
          className="conta-form"
          onSubmit={(event) => void submit(event)}
          noValidate
          aria-label={t('conta.entrar.form')}
        >
          <Field
            label={t('conta.campo.email')}
            type="email"
            name="email"
            autoComplete="username"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <Field
            label={t('conta.campo.senha')}
            type="password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <FormError>{error}</FormError>
          <NeedsNetwork>
            <Button type="submit" disabled={busy} arrow>
              {busy ? t('conta.entrar.busy') : t('conta.entrar.submit')}
            </Button>
          </NeedsNetwork>
        </form>
        {google ? (
          <>
            <div className="conta-or">{t('conta.ou')}</div>
            <NeedsNetwork>
              <a className="pbtn gh" href={googleStartUrl({ age13: false, returnTo: AFTER })}>
                {t('conta.entrar.google')}
              </a>
            </NeedsNetwork>
          </>
        ) : null}
        <p className="conta-alt">
          {t('conta.entrar.semConta')}
          <UiLink to="/app/criar-conta">{t('conta.entrar.criar')}</UiLink>
        </p>
      </Card>
    </>
  )
}
