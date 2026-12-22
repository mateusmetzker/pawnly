import { t } from '../../lib/i18n'
import { cx, Icon } from '../../ui'
import { REPO } from './links'

/**
 * O botão do repositório. Sem endereço em `links.ts` ele não é link: avisa que o repositório
 * ainda vem, em vez de levar a lugar nenhum.
 */
export function RepoButton({ path = '', label }: { path?: string; label: string }) {
  if (!REPO.url) {
    return (
      <span className="soon">
        <Icon name="code" />
        {t('landing.repo.soon')}
      </span>
    )
  }
  return (
    <a className={cx('btn', 'p')} href={`${REPO.url}${path}`} rel="noopener">
      <Icon name="code" />
      {label}
    </a>
  )
}
