import { useRegistry } from '../../app/useRegistry'
import { t } from '../../lib/i18n'
import { ActionRow, IconSquare, PageHeader, PipEmpty } from '../../ui'

/** O hub Treinar: um atalho para cada área de treino registrada (quebra-cabeças, aberturas, jogar). */
export function Treinar() {
  const { trainItems } = useRegistry()
  return (
    <>
      <PageHeader title={t('treinar.title')} subtitle={t('treinar.subtitle')} lead={<IconSquare icon="target" />} />
      {trainItems.length === 0 ? (
        <PipEmpty
          mood="piscando"
          text={t('treinar.pip.empty')}
          action={{ label: t('treinar.toTrail'), to: '/app/trilha', icon: 'trail' }}
        />
      ) : (
        <div className="panel">
          {trainItems.map((item) => (
            <ActionRow key={item.id} icon={item.icon} title={t(item.labelKey)} to={item.to} />
          ))}
        </div>
      )}
    </>
  )
}
