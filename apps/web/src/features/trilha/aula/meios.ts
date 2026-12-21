import type { Marca } from '@pawnly/core'
import type { Meios, Tocador } from './controlador'

/** Onde moram o áudio e as marcas de cada fala, gerados no build. */
export const caminhoDoAudio = (voz: string) => `/voz/${voz}.mp3`
export const caminhoDasMarcas = (voz: string) => `/voz/${voz}.json`

function tocaMp3(): boolean {
  return typeof Audio !== 'undefined' && new Audio().canPlayType('audio/mpeg') !== ''
}

/** O áudio pré-gerado e, na falta dele, a voz do aparelho. */
export const meiosDoNavegador: Meios = {
  async carregar(voz) {
    if (!tocaMp3()) return null
    const resposta = await fetch(caminhoDasMarcas(voz))
    if (!resposta.ok) return null
    const marcas = (await resposta.json()) as Marca[]
    const audio = new Audio(caminhoDoAudio(voz))
    return { audio: audio as unknown as Tocador, marcas }
  },
  falarNoAparelho(texto, fim, ritmo = 1) {
    const sintese = typeof window === 'undefined' ? undefined : window.speechSynthesis
    const vozes = sintese?.getVoices().filter((v) => /^pt/i.test(v.lang)) ?? []
    const voz = vozes.find((v) => /br/i.test(v.lang)) ?? vozes[0]
    if (!sintese || !voz) return null
    const fala = new SpeechSynthesisUtterance(texto)
    fala.voice = voz
    fala.lang = voz.lang
    fala.rate = ritmo
    fala.onend = fim
    sintese.cancel()
    sintese.speak(fala)
    return () => {
      fala.onend = null
      sintese.cancel()
    }
  },
}

/** Guarda o áudio da lição inteira para ela falar sem rede depois (o service worker fica com a cópia). */
export function guardarParaSemRede(vozes: readonly string[]): void {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker?.controller) return
  void (async () => {
    for (const voz of vozes) {
      await Promise.all([fetch(caminhoDoAudio(voz)), fetch(caminhoDasMarcas(voz))]).catch(() => [])
    }
  })()
}
