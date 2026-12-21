import './pwa.css'
import { Button, Icon } from '../../ui'
import { t } from '../i18n'
import { useAppUpdate } from './update'

/**
 * Aviso de versão nova com o botão "Atualizar" (PWA-05). A casca desenha este componente em toda
 * tela do app. Ele só oferece: a tela em uso fica como está até a pessoa clicar.
 */
export function UpdatePrompt() {
  const update = useAppUpdate()
  if (!update.ready) return null
  return (
    <div className="fb info update">
      <Icon name="sync" />
      <span role="status">{t('instalar.update.text')}</span>
      <Button fit onClick={update.apply}>
        {t('instalar.update.action')}
      </Button>
    </div>
  )
}
