import './conta.css'
import { PasswordBodySchema } from '@pawnly/core'
import { type FormEvent, useState } from 'react'
import { ApiError } from '../../lib/api'
import { createResourceCache, useResource } from '../../lib/content'
import { LOCALE, t, tn } from '../../lib/i18n'
import { useSession } from '../../lib/session'
import {
  type Account,
  changePassword,
  deleteAccount,
  loadAccount,
  logOut,
  type PendingSummary,
} from '../../lib/session/account'
import { useStoreStatus } from '../../lib/store'
import { useSyncStatus } from '../../lib/sync'
import { Button, Card, Feedback, IconSquare, LoadState, NeedsNetwork, PageHeader, PipSay } from '../../ui'
import { errorText } from './errors'
import { Field, FormError } from './parts'

const accountCache = createResourceCache()

function accessText(account: Account): string {
  if (account.google && account.hasPassword) return t('conta.painel.acesso.ambos')
  return t(account.google ? 'conta.painel.acesso.google' : 'conta.painel.acesso.senha')
}

function createdOn(account: Account): string {
  const date = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' }).format(
    new Date(account.createdAt),
  )
  return t('conta.painel.desde', { date })
}

/** Trocar a senha, ou definir a primeira numa conta que só entra pelo Google (DA-10). */
function PasswordForm({ account, onSaved }: { account: Account; onSaved: () => void }) {
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const title = t(account.hasPassword ? 'conta.senha.trocar' : 'conta.senha.definir')

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSaved(false)
    const input = account.hasPassword ? { password, currentPassword: current } : { password }
    const checked = PasswordBodySchema.safeParse(input)
    if (!checked.success) {
      const onCurrent = checked.error.issues.some((issue) => issue.path[0] === 'currentPassword')
      setError(
        t(
          onCurrent ? 'conta.erro.senhaAtual' : password.length < 8 ? 'conta.erro.senhaCurta' : 'conta.erro.senhaLonga',
        ),
      )
      return
    }
    setBusy(true)
    setError(null)
    try {
      await changePassword(checked.data)
      setCurrent('')
      setPassword('')
      setSaved(true)
      onSaved()
    } catch (failure) {
      const wrongCurrent = failure instanceof ApiError && failure.code === 'invalid_credentials'
      setError(wrongCurrent ? t('conta.erro.senhaAtual') : errorText(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="conta-card idlg">
      <h2>{t('conta.senha.title')}</h2>
      {account.hasPassword ? null : <p className="conta-text">{t('conta.senha.definirDica')}</p>}
      <form className="conta-form" onSubmit={(event) => void submit(event)} noValidate aria-label={title}>
        {account.hasPassword ? (
          <Field
            label={t('conta.campo.senhaAtual')}
            type="password"
            name="current-password"
            autoComplete="current-password"
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
          />
        ) : null}
        <Field
          label={t('conta.campo.senhaNova')}
          hint={t('conta.campo.senhaDica')}
          type="password"
          name="new-password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <FormError>{error}</FormError>
        {saved ? (
          <Feedback tone="ok" icon="check" role="status">
            {t('conta.senha.ok')}
          </Feedback>
        ) : null}
        <NeedsNetwork>
          <Button type="submit" variant="ghost" disabled={busy} icon="lock">
            {busy ? t('conta.senha.busy') : title}
          </Button>
        </NeedsNetwork>
      </form>
    </Card>
  )
}

/** O que a conta diz do sync: tudo enviado, enviando, ou quantos registros esperam a conexão. */
function SyncLine() {
  const sync = useSyncStatus()
  const { pending } = useStoreStatus()
  const text =
    sync === 'syncing'
      ? t('conta.painel.sync.syncing')
      : sync === 'idle' && pending === 0
        ? t('conta.painel.sync.synced')
        : tn('conta.painel.sync.pending', pending)
  return (
    <Card className="conta-card idlg">
      <h2>{t('conta.painel.sync.title')}</h2>
      <p className="conta-text" role="status">
        {text}
      </p>
      <div className="conta-actions">
        <Button variant="ghost" to="/app/progresso" icon="chart">
          {t('conta.painel.sync.ver')}
        </Button>
      </div>
    </Card>
  )
}

type Step = 'idle' | 'leaving' | 'confirmLeave' | 'confirmDelete' | 'deleting'

/**
 * A tela da conta: quem está na sessão, o estado do sync, a senha, sair e
 * excluir a conta. Sair com atividades não enviadas avisa quantas seriam
 * apagadas e pede confirmação (DA-07); excluir pede confirmação e apaga na
 * hora (AUTH-06).
 */
export function Conta() {
  const session = useSession()
  const [step, setStep] = useState<Step>('idle')
  const [pending, setPending] = useState<PendingSummary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const userId = session.status === 'signedIn' ? session.user?.id : undefined
  const account = useResource(accountCache, userId ? `me:${userId}` : null, loadAccount)

  async function leave(force: boolean) {
    setStep('leaving')
    setError(null)
    try {
      const result = await logOut({ force })
      if (result.done) {
        setNotice(t('conta.painel.saiu'))
        setStep('idle')
      } else {
        setPending(result.pending)
        setStep('confirmLeave')
      }
    } catch (failure) {
      setError(errorText(failure))
      setStep('idle')
    }
  }

  async function remove() {
    setStep('deleting')
    setError(null)
    try {
      await deleteAccount()
      accountCache.clear()
      setNotice(t('conta.painel.excluida'))
      setStep('idle')
    } catch (failure) {
      setError(errorText(failure))
      setStep('confirmDelete')
    }
  }

  if (session.status === 'guest') {
    return (
      <>
        <PageHeader
          title={t('conta.painel.title')}
          subtitle={t('conta.painel.convidado.subtitle')}
          lead={<IconSquare icon="user" />}
        />
        {notice ? (
          <Feedback tone="info" icon="check" role="status">
            {notice}
          </Feedback>
        ) : null}
        <PipSay mood="feliz">{t('conta.painel.convidado.pip')}</PipSay>
        <Card className="conta-card idlg">
          <p className="conta-text">{t('conta.painel.convidado.texto')}</p>
          <div className="conta-actions">
            <Button to="/app/criar-conta" arrow>
              {t('conta.painel.convidado.criar')}
            </Button>
            <Button variant="ghost" to="/app/entrar">
              {t('conta.painel.convidado.entrar')}
            </Button>
          </div>
        </Card>
      </>
    )
  }

  const email = session.user?.email ?? ''
  const who = (
    <div className="conta-who">
      <span className="av">{email.slice(0, 1).toUpperCase()}</span>
      <span className="t">
        <small>{t('conta.painel.email')}</small>
        <b>{email}</b>
      </span>
    </div>
  )

  const leaveCard =
    step === 'confirmLeave' && pending ? (
      <Card className="conta-card idlg" role="alertdialog" aria-label={t('conta.sair.title')}>
        <h2>{t('conta.sair.title')}</h2>
        <p className="conta-text">{tn('conta.sair.pendentes', pending.activities)}</p>
        <div className="conta-actions">
          <Button onClick={() => setStep('idle')} icon="sync">
            {t('conta.sair.ficar')}
          </Button>
          <Button variant="ghost" onClick={() => void leave(true)} icon="exit">
            {t('conta.sair.confirmar')}
          </Button>
        </div>
      </Card>
    ) : null

  if (session.status === 'expired') {
    return (
      <>
        <PageHeader
          title={t('conta.painel.title')}
          subtitle={t('conta.painel.expirada.subtitle')}
          lead={<IconSquare icon="user" />}
        />
        <Card className="conta-card idlg">
          {who}
          <p className="conta-text">{t('conta.painel.expirada.texto')}</p>
          <FormError>{error}</FormError>
          <div className="conta-actions">
            <Button to="/app/entrar" arrow>
              {t('conta.painel.expirada.entrar')}
            </Button>
            <Button variant="ghost" onClick={() => void leave(false)} disabled={step === 'leaving'} icon="exit">
              {step === 'leaving' ? t('conta.sair.busy') : t('conta.sair.action')}
            </Button>
          </div>
        </Card>
        {leaveCard}
      </>
    )
  }

  return (
    <>
      <PageHeader title={t('conta.painel.title')} subtitle={email} lead={<IconSquare icon="user" />} />
      <Card className="conta-card idlg">
        {who}
        <LoadState state={account.state} onRetry={account.retry}>
          {account.data ? (
            <>
              <p className="conta-text">{createdOn(account.data)}</p>
              <p className="conta-text">{accessText(account.data)}</p>
            </>
          ) : null}
        </LoadState>
      </Card>
      <SyncLine />
      {account.data ? <PasswordForm account={account.data} onSaved={account.retry} /> : null}
      <Card className="conta-card idlg">
        <FormError>{error}</FormError>
        <div className="conta-actions">
          <Button variant="ghost" onClick={() => void leave(false)} disabled={step === 'leaving'} icon="exit">
            {step === 'leaving' ? t('conta.sair.busy') : t('conta.sair.action')}
          </Button>
          <NeedsNetwork>
            <Button variant="ghost" onClick={() => setStep('confirmDelete')} disabled={step === 'deleting'} icon="x">
              {t('conta.excluir.action')}
            </Button>
          </NeedsNetwork>
        </div>
      </Card>
      {leaveCard}
      {step === 'confirmDelete' || step === 'deleting' ? (
        <Card className="conta-card idlg" role="alertdialog" aria-label={t('conta.excluir.title')}>
          <h2>{t('conta.excluir.title')}</h2>
          <p className="conta-text">{t('conta.excluir.texto')}</p>
          <div className="conta-actions">
            <Button onClick={() => setStep('idle')} disabled={step === 'deleting'}>
              {t('conta.excluir.cancelar')}
            </Button>
            <Button variant="ghost" onClick={() => void remove()} disabled={step === 'deleting'} icon="x">
              {step === 'deleting' ? t('conta.excluir.busy') : t('conta.excluir.confirmar')}
            </Button>
          </div>
        </Card>
      ) : null}
    </>
  )
}
