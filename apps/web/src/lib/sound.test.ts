import { existsSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, expect, it, vi } from 'vitest'
import pwa from '../../pwa.config'
import { updateSettings } from './settings'
import { play, SOUNDS, soundUrl } from './sound'

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public')

const started: unknown[] = []
const built = vi.fn()

class FakeAudio {
  state = 'running'
  destination = {}
  constructor() {
    built()
  }
  resume = vi.fn()
  decodeAudioData = async (data: ArrayBuffer) => new TextDecoder().decode(data)
  createBufferSource() {
    const source = { buffer: null as unknown, connect: () => {}, start: () => started.push(source.buffer) }
    return source
  }
}

afterEach(() => {
  updateSettings({ sounds: true })
  started.length = 0
  vi.unstubAllGlobals()
})

it('CLB-02 com o som das peças desligado nada toca, e o ajuste fica guardado', () => {
  vi.stubGlobal('AudioContext', FakeAudio)
  updateSettings({ sounds: false })
  play('lance')
  expect(built).not.toHaveBeenCalled()
  expect(localStorage.getItem('pawnly-sons')).toBe('0')
})

it('SOM-01 cada evento toca o arquivo dele, com um só contexto e sem buscar de novo', async () => {
  const asked: string[] = []
  vi.stubGlobal('AudioContext', FakeAudio)
  vi.stubGlobal('fetch', async (url: string) => {
    asked.push(url)
    return new Response(url)
  })
  play('xeque')
  play('vitoria')
  await vi.waitFor(() => expect(started).toEqual(['/sons/xeque.wav', '/sons/vitoria.wav']))
  // todos são carregados de uma vez, para o lance seguinte não esperar pela rede
  expect(asked.sort()).toEqual(SOUNDS.map(soundUrl).sort())
  expect(built).toHaveBeenCalledTimes(1)
})

it('SOM-02 os dez sons vão no build e no pré-cache do PWA, para tocar sem rede', () => {
  expect(SOUNDS).toHaveLength(10)
  for (const sound of SOUNDS) expect(existsSync(join(PUBLIC, soundUrl(sound))), sound).toBe(true)
  for (const sound of SOUNDS) expect(statSync(join(PUBLIC, soundUrl(sound))).size).toBeGreaterThan(1000)
  expect(pwa.injectManifest?.globPatterns?.join()).toContain('wav')
})
