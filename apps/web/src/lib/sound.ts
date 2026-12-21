/**
 * O som da peça pousando na madeira, gerado na hora (sem arquivo, então vale sem rede): um estalo
 * de ruído curto filtrado. A captura é mais grave. Respeita o ajuste "Som das peças".
 */
import { getSettings } from './settings'

let context: AudioContext | null = null

export function clack(capture = false): void {
  if (!getSettings().sounds || typeof AudioContext === 'undefined') return
  try {
    context ??= new AudioContext()
    const length = Math.floor(context.sampleRate * 0.09)
    const buffer = context.createBuffer(1, length, context.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 6
    const source = context.createBufferSource()
    const filter = context.createBiquadFilter()
    const gain = context.createGain()
    source.buffer = buffer
    filter.type = 'bandpass'
    filter.frequency.value = capture ? 420 : 780
    filter.Q.value = 1.4
    gain.gain.value = capture ? 0.9 : 0.55
    source.connect(filter).connect(gain).connect(context.destination)
    source.start()
  } catch {
    // Sem áudio liberado pelo navegador: a jogada segue sem som.
  }
}
