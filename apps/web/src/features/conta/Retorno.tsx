import './conta.css'
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { t } from '../../lib/i18n'
import { finishGoogle } from '../../lib/session/account'
import { IconSquare, LoadState, PageHeader, PipEmpty } from '../../ui'
import { errorText, googleErrorText } from './errors'
import { JuntarProgresso } from './JuntarProgresso'
import { safeReturnTo } from './parts'

/**
 * A volta do Google: a api manda o navegador para cá com um código de uso
 * único, e esta tela o troca pela sessão. O token nunca passa pela URL.
 */
export function Retorno() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const code = params.get('code')
  const destination = safeReturnTo(params.get('returnTo'))
  const [phase, setPhase] = useState<'working' | 'asking' | 'failed'>(code ? 'working' : 'failed')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!code) return
    let alive = true
    finishGoogle(code).then(
      ({ guestProgress }) => {
        if (!alive) return
        if (guestProgress) setPhase('asking')
        else navigate(destination, { replace: true })
      },
      (failure: unknown) => {
        if (!alive) return
        setError(
          (failure as { code?: string } | null)?.code === 'invalid_code'
            ? googleErrorText('invalid_code')
            : errorText(failure),
        )
        setPhase('failed')
      },
    )
    return () => {
      alive = false
    }
  }, [code, destination, navigate])

  const header = <PageHeader title={t('conta.retorno.title')} lead={<IconSquare icon="user" />} />

  if (phase === 'asking') {
    return (
      <>
        {header}
        <JuntarProgresso onDone={() => navigate(destination, { replace: true })} />
      </>
    )
  }
  if (phase === 'working') {
    return (
      <>
        {header}
        <LoadState state="loading" loadingText={t('conta.retorno.working')} />
      </>
    )
  }
  return (
    <>
      {header}
      <PipEmpty
        mood="pensando"
        text={error ?? t('conta.retorno.pip')}
        action={{ label: t('conta.retorno.voltar'), to: '/app/entrar' }}
      />
    </>
  )
}
