import { t } from '../../lib/i18n'
import { Button, PipSay } from '../../ui'
import { DocChecks, DocPage, DocSection, DocTerms } from '../landing/DocPage'

/**
 * A página de privacidade (PRV-02): diz, em PT-BR, exatamente o que o Pawnly coleta. A lista segue
 * o contrato da API (contas, sessões, eventos de progresso, partida) e os dados técnicos de DA-09.
 * Mudou o que o servidor guarda, muda esta página.
 */

/** Os quatro dados de PRV-02. */
export const COLLECTED = ['email', 'password', 'progress', 'settings'] as const
/** Os dados técnicos que outros critérios exigem (DA-09), mais os registros e o cookie do login com Google. */
export const TECHNICAL = ['google', 'session', 'attempts', 'timezone', 'logs', 'cookie'] as const
const NEVER = ['ads', 'analytics', 'origin', 'name'] as const
const TIME = ['account', 'delete', 'session', 'attempts'] as const
const RIGHTS = ['access', 'fix', 'delete', 'carry', 'share'] as const

export function Privacidade() {
  return (
    <DocPage title={t('privacidade.title')} tag={t('privacidade.tag')} lead={t('privacidade.lead')}>
      <p className="docmeta">{t('privacidade.updated')}</p>
      <PipSay mood="feliz">{t('privacidade.pip.summary')}</PipSay>

      <DocSection title={t('privacidade.guest.title')}>
        <p>{t('privacidade.guest.text')}</p>
        <p>{t('privacidade.guest.clear')}</p>
      </DocSection>

      <DocSection title={t('privacidade.account.title')}>
        <p>{t('privacidade.account.intro')}</p>
        <DocTerms base="privacidade.account.items" ids={COLLECTED} />
      </DocSection>

      <DocSection title={t('privacidade.technical.title')}>
        <p>{t('privacidade.technical.intro')}</p>
        <DocTerms base="privacidade.technical.items" ids={TECHNICAL} />
      </DocSection>

      <DocSection title={t('privacidade.never.title')}>
        <DocChecks base="privacidade.never.items" ids={NEVER} />
      </DocSection>

      <DocSection title={t('privacidade.third.title')}>
        <p>{t('privacidade.third.text')}</p>
      </DocSection>

      <DocSection title={t('privacidade.time.title')}>
        <DocChecks base="privacidade.time.items" ids={TIME} />
      </DocSection>

      <DocSection title={t('privacidade.rights.title')}>
        <p>{t('privacidade.rights.intro')}</p>
        <DocChecks base="privacidade.rights.items" ids={RIGHTS} />
        <p>{t('privacidade.rights.basis')}</p>
        <p>{t('privacidade.rights.controller')}</p>
      </DocSection>

      <DocSection title={t('privacidade.age.title')}>
        <p>{t('privacidade.age.text')}</p>
      </DocSection>

      <DocSection title={t('privacidade.changes.title')}>
        <p>{t('privacidade.changes.text')}</p>
      </DocSection>

      <div className="doclinks">
        <Button variant="ghost" fit icon="scale" to="/licencas">
          {t('privacidade.links.licenses')}
        </Button>
        <Button fit arrow to="/app">
          {t('privacidade.links.app')}
        </Button>
      </div>
    </DocPage>
  )
}
