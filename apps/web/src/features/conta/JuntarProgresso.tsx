import { useState } from 'react'
import { t } from '../../lib/i18n'
import { mergeGuestProgress } from '../../lib/session/account'
import { Button, Card, PipSay } from '../../ui'
import { errorText } from './errors'
import { FormError } from './parts'

/**
 * A pergunta de quem entra numa conta que já existe com progresso de
 * convidado no aparelho (DA-06): juntar ou deixar como está. Num aparelho
 * dividido, juntar sem perguntar misturaria duas pessoas.
 */
export function JuntarProgresso({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function merge() {
    setBusy(true)
    setError(null)
    try {
      await mergeGuestProgress()
      onDone()
    } catch (failure) {
      setError(errorText(failure))
      setBusy(false)
    }
  }

  return (
    <>
      <PipSay mood="pensando">{t('conta.juntar.pip')}</PipSay>
      <Card className="conta-card idlg">
        <h2>{t('conta.juntar.title')}</h2>
        <p className="conta-text">{t('conta.juntar.texto')}</p>
        <FormError>{error}</FormError>
        <div className="conta-actions">
          <Button onClick={() => void merge()} disabled={busy} icon="sync">
            {busy ? t('conta.juntar.busy') : t('conta.juntar.sim')}
          </Button>
          <Button variant="ghost" onClick={onDone} disabled={busy}>
            {t('conta.juntar.nao')}
          </Button>
        </div>
      </Card>
    </>
  )
}
