import { useSyncExternalStore } from 'react'

/**
 * Ajustes do aparelho (DA-14): tema, "Mostrar o Pip" e "Permitir voltar
 * lance". Ficam só no `localStorage`; nada vai para a conta.
 */

export type ThemeChoice = 'system' | 'light' | 'dark'

export const VOICE_RATES = [0.75, 1, 1.25] as const
export type VoiceRate = (typeof VOICE_RATES)[number]

export interface Settings {
  /** `system` segue o aparelho; `light` e `dark` são a escolha da pessoa (UI-02). */
  theme: ThemeChoice
  /** Desligado, o desenho do Pip some e as frases continuam em texto (MAS-13). */
  showPip: boolean
  /** Começa ligado (DA-14). */
  allowTakeback: boolean
  /** O som da peça na madeira (CLB-02). */
  sounds: boolean
  /** A velocidade da voz do Pip nas aulas (CLB-05). */
  voiceRate: VoiceRate
}

export const STORAGE_KEYS = {
  theme: 'pawnly-theme',
  showPip: 'pawnly-pip',
  allowTakeback: 'pawnly-takeback',
  sounds: 'pawnly-sons',
  voiceRate: 'pawnly-voz-ritmo',
} as const

/** A cor da barra do navegador em cada tema: o chão dos tokens. */
const THEME_COLOR = { light: '#f7f1e5', dark: '#17111c' } as const

const DARK_QUERY = '(prefers-color-scheme: dark)'

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // Sem localStorage (modo privado antigo): o ajuste vale até fechar a aba.
  }
}

function load(): Settings {
  const theme = read(STORAGE_KEYS.theme)
  return {
    theme: theme === 'light' || theme === 'dark' ? theme : 'system',
    showPip: read(STORAGE_KEYS.showPip) !== '0',
    allowTakeback: read(STORAGE_KEYS.allowTakeback) !== '0',
    sounds: read(STORAGE_KEYS.sounds) !== '0',
    voiceRate: VOICE_RATES.find((rate) => String(rate) === read(STORAGE_KEYS.voiceRate)) ?? 1,
  }
}

let current: Settings = load()
const listeners = new Set<() => void>()

function systemPrefersDark(): boolean {
  return (
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(DARK_QUERY).matches
  )
}

/** O tema que está na tela agora: a escolha da pessoa ou, sem escolha, o do aparelho. */
export function effectiveTheme(settings: Settings = current): 'light' | 'dark' {
  if (settings.theme !== 'system') return settings.theme
  return systemPrefersDark() ? 'dark' : 'light'
}

/** Põe o tema escolhido em `data-theme` na raiz, como no protótipo; `system` tira o atributo. */
export function applyTheme(settings: Settings = current): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (settings.theme === 'system') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', settings.theme)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[effectiveTheme(settings)])
}

export function getSettings(): Settings {
  return current
}

export function updateSettings(patch: Partial<Settings>): void {
  current = { ...current, ...patch }
  if (patch.theme !== undefined) write(STORAGE_KEYS.theme, patch.theme === 'system' ? null : patch.theme)
  if (patch.showPip !== undefined) write(STORAGE_KEYS.showPip, patch.showPip ? '1' : '0')
  if (patch.allowTakeback !== undefined) write(STORAGE_KEYS.allowTakeback, patch.allowTakeback ? '1' : '0')
  if (patch.sounds !== undefined) write(STORAGE_KEYS.sounds, patch.sounds ? '1' : '0')
  if (patch.voiceRate !== undefined) write(STORAGE_KEYS.voiceRate, String(patch.voiceRate))
  applyTheme()
  for (const listener of [...listeners]) listener()
}

export function subscribeSettings(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Relê o `localStorage` (outra aba mudou um ajuste, ou um teste começou). */
export function reloadSettings(): void {
  current = load()
  applyTheme()
  for (const listener of [...listeners]) listener()
}

let started = false

/** Liga os ajustes à página: aplica o tema e acompanha o aparelho e as outras abas. Chamado uma vez no boot. */
export function startSettings(): void {
  reloadSettings()
  if (started || typeof window === 'undefined') return
  started = true
  window.addEventListener('storage', (event) => {
    if (event.key === null || (Object.values(STORAGE_KEYS) as string[]).includes(event.key)) reloadSettings()
  })
  if (typeof window.matchMedia === 'function') {
    window.matchMedia(DARK_QUERY).addEventListener('change', () => {
      applyTheme()
      for (const listener of [...listeners]) listener()
    })
  }
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribeSettings, getSettings, getSettings)
}
