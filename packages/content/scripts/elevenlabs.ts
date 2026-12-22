/** Uma fala no ElevenLabs: o mp3 e o tempo de cada palavra. */
import type { Voz } from './voz'

export interface Alinhamento {
  characters: string[]
  character_start_times_seconds: number[]
  character_end_times_seconds: number[]
}

/** `[início em ms, fim em ms, índice do primeiro caractere da palavra]`, como o app lê. */
export function marcasDoAlinhamento(alinhamento: Alinhamento): [number, number, number][] {
  const { characters, character_start_times_seconds: de, character_end_times_seconds: ate } = alinhamento
  return [...characters.join('').matchAll(/\S+/g)].map((palavra) => [
    Math.round((de[palavra.index] ?? 0) * 1000),
    Math.round((ate[palavra.index + palavra[0].length - 1] ?? 0) * 1000),
    palavra.index,
  ])
}

export async function falar(texto: string, voz: Voz, segredo: string) {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voz.id)}/with-timestamps?output_format=mp3_44100_64`
  for (let tentativa = 1; ; tentativa++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'xi-api-key': segredo, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: texto, model_id: voz.modelo }),
    })
    if (res.ok) {
      const corpo = (await res.json()) as { audio_base64: string; alignment: Alinhamento }
      return { mp3: Buffer.from(corpo.audio_base64, 'base64'), marcas: marcasDoAlinhamento(corpo.alignment) }
    }
    const erro = (await res.json().catch(() => ({}))) as { detail?: { status?: string } }
    const motivo = erro.detail?.status ?? ''
    // cota esgotada ou plano: parar, sem insistir (a entrega espera a cota)
    if ((res.status === 429 || res.status >= 500) && motivo !== 'quota_exceeded' && tentativa < 30) {
      const espera = Number(res.headers.get('retry-after')) || Math.min(tentativa, 10)
      await new Promise((r) => setTimeout(r, espera * 1000))
      continue
    }
    throw new Error(`HTTP ${res.status} ${motivo}`)
  }
}
