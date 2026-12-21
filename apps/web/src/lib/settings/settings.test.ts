import { beforeEach, describe, expect, it } from 'vitest'
import { mockMatchMedia } from '../../test/setup'
import { effectiveTheme, getSettings, reloadSettings, STORAGE_KEYS, updateSettings } from './index'

const DARK = '(prefers-color-scheme: dark)'
const root = document.documentElement

describe('ajustes do aparelho', () => {
  beforeEach(() => {
    reloadSettings()
  })

  it('UI-02 sem escolha da pessoa, o tema segue a preferência do sistema', () => {
    expect(getSettings().theme).toBe('system')
    expect(root.hasAttribute('data-theme')).toBe(false)
    expect(effectiveTheme()).toBe('light')

    mockMatchMedia(DARK, true)
    reloadSettings()
    expect(getSettings().theme).toBe('system')
    expect(root.hasAttribute('data-theme')).toBe(false)
    expect(effectiveTheme()).toBe('dark')
  })

  it('UI-02 a pessoa troca o tema e a escolha vai para a raiz da página, por cima do sistema', () => {
    mockMatchMedia(DARK, true)
    updateSettings({ theme: 'light' })
    expect(root.getAttribute('data-theme')).toBe('light')
    expect(effectiveTheme()).toBe('light')

    updateSettings({ theme: 'dark' })
    expect(root.getAttribute('data-theme')).toBe('dark')
    expect(effectiveTheme()).toBe('dark')
  })

  it('UI-02 a escolha é lembrada na próxima abertura', () => {
    updateSettings({ theme: 'dark' })
    expect(localStorage.getItem(STORAGE_KEYS.theme)).toBe('dark')

    // nova abertura: a página começa sem o atributo e os ajustes são relidos
    root.removeAttribute('data-theme')
    reloadSettings()
    expect(getSettings().theme).toBe('dark')
    expect(root.getAttribute('data-theme')).toBe('dark')
  })

  it('UI-02 voltar para "sistema" esquece a escolha e tira o tema fixo', () => {
    updateSettings({ theme: 'dark' })
    updateSettings({ theme: 'system' })
    expect(localStorage.getItem(STORAGE_KEYS.theme)).toBeNull()
    expect(root.hasAttribute('data-theme')).toBe(false)
    reloadSettings()
    expect(getSettings().theme).toBe('system')
  })

  it('UI-02 a cor da barra do navegador acompanha o tema', () => {
    const meta = document.createElement('meta')
    meta.name = 'theme-color'
    document.head.append(meta)
    try {
      updateSettings({ theme: 'dark' })
      expect(meta.content).toBe('#17111c')
      updateSettings({ theme: 'light' })
      expect(meta.content).toBe('#f7f1e5')
    } finally {
      meta.remove()
    }
  })

  it('MAS-13 "Mostrar o Pip" começa ligado e o ajuste é lembrado', () => {
    expect(getSettings().showPip).toBe(true)
    updateSettings({ showPip: false })
    expect(localStorage.getItem(STORAGE_KEYS.showPip)).toBe('0')
    reloadSettings()
    expect(getSettings().showPip).toBe(false)
    updateSettings({ showPip: true })
    reloadSettings()
    expect(getSettings().showPip).toBe(true)
  })

  it('UI-02 valor estranho guardado no aparelho não quebra: vale o padrão', () => {
    localStorage.setItem(STORAGE_KEYS.theme, 'roxo')
    reloadSettings()
    expect(getSettings()).toEqual({ theme: 'system', showPip: true, allowTakeback: true, sounds: true, voiceRate: 1 })
  })
})
