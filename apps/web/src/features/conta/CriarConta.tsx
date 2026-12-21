import './conta.css'
import { SignupBodySchema } from '@pawnly/core'
import { type FormEvent, useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { t } from '../../lib/i18n'
import { useSession } from '../../lib/session'
import { googleStartUrl, hasGuestProgress, signUp } from '../../lib/session/account'
import { Button, Card, Feedback, IconSquare, NeedsNetwork, PageHeader, PipSay, Switch, UiLink } from '../../ui'
import { errorText } from './errors'
import { Field, FormError, useGoogleEnabled } from './parts'

const AFTER = '/app'

/** A primeira regra do contrato que o formulário não cumpre, na ordem dos campos, ou `null`. */
function firstProblem(input: { email: string; password: string; age13: boolean }): string | null {
  const checked = SignupBodySchema.safeParse(input)
  if (checked.success) return null
  const fields = new Set(checked.error.issues.map((issue) => String(issue.path[0])))
  if (fields.has('email')) return t('conta.erro.email')
  if (fields.has('password')) return t(input.password.length < 8 ? 'conta.erro.senhaCurta' : 'conta.erro.senhaLonga')
  return t('conta.erro.idade')
}

/**
 * Criar conta com e-mail e senha de 8 caracteres ou mais, com a marca "Tenho
 * 13 anos ou mais" (DA-05). O progresso de convidado vai sempre junto
 * (AUTH-04). E-mail já cadastrado tem uma frase que não confirma nada (AUTH-02).
 */
export function CriarConta() {
  const session = useSession()
  const navigate = useNavigate()
  const google = useGoogleEnabled()
  const [alreadyIn] = useState(session.status === 'signedIn')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [age13, setAge13] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [guestProgress, setGuestProgress] = useState(false)

  useEffect(() => {
    let alive = true
    void hasGuestProgress().then((has) => {
      if (alive) setGuestProgress(has)
    })
    return () => {
      alive = false
    }
  }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    const input = { email: email.trim(), password, age13 }
    const problem = firstProblem(input)
    if (problem !== null) {
      setError(problem)
      return
    }
    setBusy(true)
    setError(null)
    try {
      await signUp({ email: input.email, password, age13: true })
      navigate(AFTER, { replace: true })
    } catch (failure) {
      setError(errorText(failure))
      setBusy(false)
    }
  }

  if (alreadyIn) return <Navigate to="/app/conta" replace />

  return (
    <>
      <PageHeader
        title={t('conta.criar.title')}
        subtitle={t('conta.criar.subtitle')}
        lead={<IconSquare icon="user" />}
      />
      <PipSay mood="feliz">{t('conta.criar.pip')}</PipSay>
      <Card className="conta-card idlg">
        <form
          className="conta-form"
          onSubmit={(event) => void submit(event)}
          noValidate
          aria-label={t('conta.criar.form')}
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
            hint={t('conta.campo.senhaDica')}
            type="password"
            name="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <Switch
            checked={age13}
            onChange={setAge13}
            label={t('conta.criar.idade')}
            hint={t('conta.criar.idadeDica')}
          />
          <Feedback tone="info" icon="lock">
            {t('conta.criar.semRecuperacao')}
          </Feedback>
          {guestProgress ? (
            <Feedback tone="info" icon="sync">
              {t('conta.criar.levaProgresso')}
            </Feedback>
          ) : null}
          <FormError>{error}</FormError>
          <NeedsNetwork>
            <Button type="submit" disabled={busy} arrow>
              {busy ? t('conta.criar.busy') : t('conta.criar.submit')}
            </Button>
          </NeedsNetwork>
        </form>
        {google ? (
          <>
            <div className="conta-or">{t('conta.ou')}</div>
            <NeedsNetwork>
              {age13 ? (
                <a className="pbtn gh" href={googleStartUrl({ age13: true, returnTo: AFTER })}>
                  {t('conta.criar.google')}
                </a>
              ) : (
                <Button variant="ghost" onClick={() => setError(t('conta.erro.idade'))}>
                  {t('conta.criar.google')}
                </Button>
              )}
            </NeedsNetwork>
          </>
        ) : null}
        <p className="conta-alt">
          {t('conta.criar.temConta')}
          <UiLink to="/app/entrar">{t('conta.criar.entrar')}</UiLink>
        </p>
      </Card>
    </>
  )
}
