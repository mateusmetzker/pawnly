import { afterEach, expect, it, vi } from 'vitest'
import { updateSettings } from './settings'
import { clack } from './sound'

afterEach(() => {
  updateSettings({ sounds: true })
  vi.unstubAllGlobals()
})

it('CLB-02 com o som das peças desligado nada toca, e o ajuste fica guardado', () => {
  const built = vi.fn()
  vi.stubGlobal('AudioContext', built)
  updateSettings({ sounds: false })
  clack()
  expect(built).not.toHaveBeenCalled()
  expect(localStorage.getItem('pawnly-sons')).toBe('0')
})
