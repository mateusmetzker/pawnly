/**
 * Os sons do jogo, arquivos em `/sons/` que entram no pré-cache do service worker (valem sem rede).
 * Tocam pela Web Audio, que se mistura com a voz do Pip sem pausá-la. Respeita "Som das peças".
 */
import { getSettings } from './settings'

export const SOUNDS = [
  'inicio',
  'lance',
  'captura',
  'roque',
  'xeque',
  'promocao',
  'ilegal',
  'vitoria',
  'derrota',
  'empate',
] as const

export type Sound = (typeof SOUNDS)[number]

export const soundUrl = (sound: Sound): string => `/sons/${sound}.wav`

/** O som do resultado, do ponto de vista da pessoa. */
export const RESULT_SOUND = { win: 'vitoria', loss: 'derrota', draw: 'empate' } as const

let context: AudioContext | null = null
const buffers = new Map<Sound, Promise<AudioBuffer>>()

function load(audio: AudioContext, sound: Sound): Promise<AudioBuffer> {
  let buffer = buffers.get(sound)
  if (!buffer) {
    buffer = fetch(soundUrl(sound))
      .then((response) => {
        if (!response.ok) throw new Error(`som ${sound}: ${response.status}`)
        return response.arrayBuffer()
      })
      .then((data) => audio.decodeAudioData(data))
    buffers.set(sound, buffer)
    // Falhou agora (sem rede na primeira visita): a próxima vez tenta de novo.
    buffer.catch(() => buffers.delete(sound))
  }
  return buffer
}

/** O contexto de áudio, já carregando todos os sons, para nenhum lance esperar pelo arquivo. */
function open(): AudioContext | null {
  if (typeof AudioContext === 'undefined') return null
  if (context === null) {
    context = new AudioContext()
    for (const sound of SOUNDS) load(context, sound).catch(() => undefined)
  }
  return context
}

export function play(sound: Sound): void {
  // Antes do primeiro gesto o navegador segura o áudio, e o som sairia atrasado, no meio de outra coisa.
  if (!getSettings().sounds || navigator.userActivation?.hasBeenActive === false) return
  try {
    const audio = open()
    if (audio === null) return
    if (audio.state === 'suspended') void audio.resume()
    load(audio, sound).then(
      (buffer) => {
        const source = audio.createBufferSource()
        source.buffer = buffer
        source.connect(audio.destination)
        source.start()
      },
      () => undefined,
    )
  } catch {
    // Sem áudio liberado pelo navegador: a jogada segue sem som.
  }
}

/** No primeiro gesto da pessoa os sons são carregados, antes do primeiro lance. */
if (typeof window !== 'undefined') {
  const warm = () => {
    if (!getSettings().sounds) return
    try {
      open()
    } catch {
      // Sem áudio neste navegador.
    }
  }
  window.addEventListener('pointerdown', warm, { once: true, capture: true })
  window.addEventListener('keydown', warm, { once: true, capture: true })
}
