import { createContext, isValidElement, type ReactElement, type ReactNode, useContext } from 'react'
import { hasText, t } from '../../lib/i18n'
import { Button } from '../Button'
import { cx } from '../cx'
import type { IconName } from '../Icon'
import { STAGE_BEHIND, STAGE_FRONT } from './characters'
import { PIP_BODY, PIP_FACES, PIP_SHADOW, type PipMood } from './shapes'

/**
 * "Mostrar o Pip" (MAS-13). A casca alimenta com o ajuste da pessoa:
 * `<PipVisibilityContext.Provider value={settings.showPip}>`. Com `false`, todo desenho do Pip
 * some e as frases continuam na tela, em texto.
 */
export const PipVisibilityContext = createContext<boolean>(true)

/** A fase do Pip (CLB-07), de 0 (peão) a 5 (dama). A casca alimenta com as lições concluídas. */
export const PipStageContext = createContext(0)

/** Diz se o desenho do Pip aparece: a prop, quando vem, vale mais que o contexto. */
export function useShowPip(override?: boolean): boolean {
  const fromSettings = useContext(PipVisibilityContext)
  return override ?? fromSettings
}

export type PipSize = 'md' | 'lg' | 'xl' | 'xxl'

export interface PipProps {
  /** Expressão: feliz, pensando, errou, vitoria (com coroa), sono ou piscando. */
  mood?: PipMood
  /** `md` acompanha o texto (3.3em); `lg` tem 96 px; `xl` e `xxl` são os dos estados vazios. */
  size?: PipSize
  /** Força mostrar ou esconder, sem olhar o ajuste. */
  show?: boolean
  className?: string
}

/** O desenho do Pip. É sempre decorativo (`aria-hidden`): a frase dele vai em texto, ao lado (MAS-10). */
export function Pip({ mood = 'feliz', size = 'md', show, className }: PipProps) {
  const visible = useShowPip(show)
  const stage = useContext(PipStageContext)
  if (!visible) return null
  return (
    <span className={cx('mas', size !== 'md' && size, className)} data-pip={mood}>
      <svg className="pip" viewBox="0 0 120 132" aria-hidden="true" focusable="false">
        {PIP_SHADOW}
        <g className="pip-b">
          {STAGE_BEHIND[stage]}
          {PIP_BODY}
          {PIP_FACES[mood]}
          {/* A coroa da vitória e a touca do sono já ocupam a cabeça. */}
          {stage > 2 && (mood === 'vitoria' || mood === 'sono') ? null : STAGE_FRONT[stage]}
        </g>
      </svg>
    </span>
  )
}

export interface PipSayProps {
  mood?: PipMood
  /** `plain`: balão de vidro. `ok`: balão Volt, para o acerto. `night`: dentro de cartão noturno. */
  tone?: 'plain' | 'ok' | 'night'
  size?: PipSize
  /** Desenha o conjunto dentro de um cartão de vidro. */
  card?: boolean
  show?: boolean
  className?: string
  /** A frase do Pip, uma só e curta. */
  children: ReactNode
}

/** O Pip e a frase dele num balão. A frase é texto da página, anunciada como status (MAS-10). */
export function PipSay({ mood = 'feliz', tone = 'plain', size, card, show, className, children }: PipSayProps) {
  const visible = useShowPip(show)
  return (
    <div className={cx('pipb', card && 'card', tone === 'night' && 'on-night', className)} role="status">
      <Pip mood={mood} size={size} show={visible} />
      <p className={cx('say', tone === 'ok' && 'ok', tone === 'night' && 'nt', !visible && 'solo')}>{children}</p>
    </div>
  )
}

export interface PipAction {
  label: string
  onClick?: () => void
  /** Com `to`, o botão é um link. */
  to?: string
  icon?: IconName
  /** Setinha Volt no fim do botão. Padrão: ligada quando não há ícone. */
  arrow?: boolean
}

function renderAction(action: PipAction | ReactElement | undefined): ReactNode {
  if (action === undefined) return null
  if (isValidElement(action)) return action
  const { label, onClick, to, icon, arrow = icon === undefined } = action
  return to !== undefined ? (
    <Button to={to} onClick={onClick} icon={icon} arrow={arrow}>
      {label}
    </Button>
  ) : (
    <Button onClick={onClick} icon={icon} arrow={arrow}>
      {label}
    </Button>
  )
}

export interface PipEmptyProps {
  mood?: PipMood
  /** A frase que diz por que não há nada para mostrar. */
  text: ReactNode
  /** A única ação da tela vazia: `{ label, onClick | to, icon? }` ou um elemento pronto. */
  action?: PipAction | ReactElement
  /** Versão grande, para a tela inteira no desktop. */
  big?: boolean
  show?: boolean
  className?: string
}

/** Estado vazio: o Pip, uma frase que diz o porquê e um botão (MAS-08). */
export function PipEmpty({ mood = 'piscando', text, action, big, show, className }: PipEmptyProps) {
  const visible = useShowPip(show)
  return (
    <div className={cx('empty', big && 'roomy', className)}>
      <Pip mood={mood} size={big ? 'xxl' : 'xl'} show={visible} />
      <p className={cx('say', 'up', !visible && 'solo')} role="status">
        {text}
      </p>
      {renderAction(action)}
    </div>
  )
}

function kindOf(celebration: object | string): string {
  if (typeof celebration === 'string') return celebration
  const { kind, type } = celebration as { kind?: unknown; type?: unknown }
  return typeof kind === 'string' ? kind : typeof type === 'string' ? type : ''
}

export interface PipCelebrationProps {
  /**
   * A comemoração que o store devolveu (`level_up`, `trail_level_done`), como objeto com `kind`
   * ou só o nome. Sem comemoração (`null` ou `undefined`) nada é desenhado.
   */
  celebration: object | string | null | undefined
  /** A frase da comemoração. Sem ela vale a frase padrão do tipo. */
  text?: ReactNode
  /** Com `onClose` aparece o botão para seguir. */
  onClose?: () => void
  show?: boolean
  className?: string
}

/** Comemoração: o Pip vitória, de coroa, com uma frase (MAS-06). */
export function PipCelebration({ celebration, text, onClose, show, className }: PipCelebrationProps) {
  const visible = useShowPip(show)
  if (celebration === null || celebration === undefined) return null
  const key = `ui.celebration.${kindOf(celebration)}`
  const sentence = text ?? t(hasText(key) ? key : 'ui.celebration.generic')
  return (
    <div className={cx('card', 'celeb', className)}>
      <Pip mood="vitoria" size="xl" show={visible} />
      <p className={cx('say', 'ok', 'up', !visible && 'solo')} role="status">
        {sentence}
      </p>
      {onClose ? (
        <Button variant="ghost" fit onClick={onClose}>
          {t('ui.celebration.close')}
        </Button>
      ) : null}
    </div>
  )
}
