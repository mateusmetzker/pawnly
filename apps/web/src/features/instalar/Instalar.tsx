import './instalar.css'
import { useState, useSyncExternalStore } from 'react'
import { t } from '../../lib/i18n'
import { detectPlatform, PLATFORMS, type Platform, useInstallPrompt } from '../../lib/pwa'
import {
  Button,
  Card,
  Feedback,
  Icon,
  type IconName,
  IconSquare,
  Mark,
  PageHeader,
  PipSay,
  Segmented,
  useOnline,
  WIDE_QUERY,
} from '../../ui'

const PLATFORM_ICON: Record<Platform, IconName> = { android: 'phone', ios: 'phone', desktop: 'monitor' }
const STEPS = [1, 2, 3] as const
const WORKS_OFFLINE = ['lessons', 'puzzles', 'game'] as const

function subscribeWide(notify: () => void): () => void {
  const media = window.matchMedia(WIDE_QUERY)
  media.addEventListener('change', notify)
  return () => media.removeEventListener('change', notify)
}

/** A mesma quebra da casca: a partir de 1024 px a tela é a janela do desktop. */
function useWide(): boolean {
  return useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia(WIDE_QUERY).matches,
    () => false,
  )
}

/** Um passo, com o trecho entre asteriscos do texto em destaque (o nome do botão a procurar). */
function Step({ number, text }: { number: number; text: string }) {
  const [before, strong, after] = text.split('*')
  return (
    <li className="stp">
      <i aria-hidden="true">{number}</i>
      <span>
        {before}
        {strong !== undefined ? <b>{strong}</b> : null}
        {after}
      </span>
    </li>
  )
}

function Steps({ platform }: { platform: Platform }) {
  return (
    <ol className="install-steps" aria-label={t('instalar.steps.label')}>
      {STEPS.map((number) => (
        <Step key={number} number={number} text={t(`instalar.steps.${platform}.${number}`)} />
      ))}
    </ol>
  )
}

/**
 * "Instalar app" (PWA-02): os passos da plataforma detectada e o botão "Instalar" quando o
 * navegador permite. O Pip acompanha com uma frase; sem rede, ela diz que o que foi baixado
 * continua funcionando (MAS-09).
 */
export function Instalar() {
  const online = useOnline()
  const wide = useWide()
  const { canInstall, install } = useInstallPrompt()
  const [platform, setPlatform] = useState<Platform>(() =>
    detectPlatform(navigator.userAgent, navigator.maxTouchPoints),
  )
  const [requested, setRequested] = useState(false)

  const sentence = !online ? 'offline' : platform === 'desktop' ? 'desktop' : 'home'
  const pip = (
    <PipSay mood={online ? 'feliz' : 'pensando'} size={wide ? 'xl' : undefined}>
      {t(`instalar.pip.${sentence}`)}
    </PipSay>
  )

  const installButton = (
    <Button
      fit={wide}
      icon="download"
      onClick={() => {
        setRequested(true)
        void install()
      }}
    >
      {t('instalar.install')}
    </Button>
  )

  const sent = requested ? (
    <Feedback tone="ok" icon="check" role="status">
      {t('instalar.requested')}
    </Feedback>
  ) : null

  if (wide) {
    return (
      <>
        <PageHeader
          title={t('instalar.title')}
          subtitle={t(`instalar.platform.${platform}`)}
          lead={<IconSquare icon="download" variant="ink" />}
        />
        <Card className="idlg">
          {pip}
          <Steps platform={platform} />
          {canInstall ? (
            <div className="btns install-actions">
              <Button variant="ghost" fit icon="x" to="/app">
                {t('instalar.later')}
              </Button>
              {installButton}
            </div>
          ) : null}
          {sent}
        </Card>
      </>
    )
  }

  return (
    <>
      {pip}
      <div className="ihd">
        <span className="amk install-mark">
          <Mark />
        </span>
        <h1>{t('instalar.title')}</h1>
        <div className="mut">{t('instalar.lead')}</div>
      </div>
      <Segmented
        options={PLATFORMS.map((value) => ({
          value,
          label: t(`instalar.platform.${value}`),
          icon: PLATFORM_ICON[value],
        }))}
        value={platform}
        onChange={setPlatform}
        label={t('instalar.platform.label')}
        className="install-platform"
      />
      <Steps platform={platform} />
      {canInstall ? installButton : null}
      {sent}
      <Card>
        <h2>
          <Icon name="wifioff" />
          {t('instalar.offline.title')}
        </h2>
        <ul className="okl">
          {WORKS_OFFLINE.map((item) => (
            <li key={item}>
              <span className="ck">
                <Icon name="check" />
              </span>
              {t(`instalar.offline.${item}`)}
            </li>
          ))}
        </ul>
      </Card>
    </>
  )
}
