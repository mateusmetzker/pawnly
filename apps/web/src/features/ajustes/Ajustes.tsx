import './ajustes.css'
import { useRegistry } from '../../app/useRegistry'
import { t } from '../../lib/i18n'
import { type ThemeChoice, updateSettings, useSettings } from '../../lib/settings'
import { Card, IconSquare, ListRow, PageHeader, PipSay, Segmented, type SegmentedOption, Switch } from '../../ui'

const THEMES: ThemeChoice[] = ['light', 'dark', 'system']
const THEME_ICON = { system: 'monitor', light: 'sun', dark: 'moon' } as const

/** Os ajustes do aparelho: tema, "Mostrar o Pip" e "Permitir voltar lance", mais os links que as features registram. */
export function Ajustes() {
  const settings = useSettings()
  const { settingsLinks } = useRegistry()
  const themes: SegmentedOption<ThemeChoice>[] = THEMES.map((value) => ({
    value,
    label: t(`ajustes.theme.${value}`),
    icon: THEME_ICON[value],
  }))

  return (
    <>
      <PageHeader title={t('ajustes.title')} subtitle={t('ajustes.subtitle')} lead={<IconSquare icon="user" />} />
      <Card>
        <h2 className="settings-title">{t('ajustes.theme.title')}</h2>
        <Segmented
          options={themes}
          value={settings.theme}
          onChange={(theme) => updateSettings({ theme })}
          label={t('ajustes.theme.title')}
        />
      </Card>
      <Card>
        <Switch
          checked={settings.showPip}
          onChange={(showPip) => updateSettings({ showPip })}
          label={t('ajustes.pip.label')}
          hint={t('ajustes.pip.hint')}
        />
      </Card>
      <PipSay mood="feliz">{t('ajustes.pip.sample')}</PipSay>
      <Card>
        <Switch
          checked={settings.allowTakeback}
          onChange={(allowTakeback) => updateSettings({ allowTakeback })}
          label={t('ajustes.takeback.label')}
          hint={t('ajustes.takeback.hint')}
        />
      </Card>
      <Card>
        <Switch
          checked={settings.sounds}
          onChange={(sounds) => updateSettings({ sounds })}
          label={t('ajustes.sounds.label')}
          hint={t('ajustes.sounds.hint')}
        />
      </Card>
      {settingsLinks.length > 0 ? (
        <nav className="panel" aria-label={t('ajustes.more')}>
          {settingsLinks.map((link) => (
            <ListRow key={link.to} title={t(link.labelKey)} icon={link.icon} to={link.to} />
          ))}
        </nav>
      ) : null}
    </>
  )
}
