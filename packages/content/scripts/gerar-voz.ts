/**
 * Gera o áudio das aulas pelo Speechify: `node --import tsx packages/content/scripts/gerar-voz.ts`
 * (`--contar` só soma os caracteres que faltam). A chave vem de `SPEECHIFY_API_KEY` ou de
 * `~/.config/pawnly/speechify.key` e nunca é impressa. Cada fala vira `<chave>.mp3` e `<chave>.json`
 * (tempo de cada palavra); o que já existe não é gerado de novo. Os arquivos ficam fora do git.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadContent } from '../src/load'
import { VOZ } from './voz'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '../../..')
const WEB = join(RAIZ, 'apps/web/public/voz')
const APP = join(RAIZ, 'apps/mobile/assets/voz')

const falas = new Map<string, string>()
for (const licao of Object.values(loadContent().lessons)) {
  for (const { aula } of licao.steps) {
    if (!aula) continue
    for (const fala of [...aula.explica, aula.vez, aula.dica, aula.acerto, ...(aula.porque ? [aula.porque] : [])])
      falas.set(fala.voz, fala.texto)
  }
}
const pronta = (chave: string) => existsSync(join(WEB, `${chave}.mp3`)) && existsSync(join(WEB, `${chave}.json`))
const faltam = [...falas].filter(([chave]) => !pronta(chave))
const caracteres = faltam.reduce((soma, [, texto]) => soma + texto.length, 0)
console.log(`${falas.size} falas, ${faltam.length} a gerar, ${caracteres} caracteres`)

function chaveDaApi(): string {
  const arquivo = join(homedir(), '.config/pawnly/speechify.key')
  const chave = process.env.SPEECHIFY_API_KEY ?? (existsSync(arquivo) ? readFileSync(arquivo, 'utf8') : '')
  if (!chave.trim()) throw new Error(`sem chave: defina SPEECHIFY_API_KEY ou crie ${arquivo}`)
  return chave.trim()
}

async function gerar(chave: string, texto: string, segredo: string): Promise<void> {
  for (let tentativa = 1; ; tentativa++) {
    const res = await fetch('https://api.speechify.ai/v1/audio/speech', {
      method: 'POST',
      headers: { Authorization: `Bearer ${segredo}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: texto,
        voice_id: VOZ.id,
        language: VOZ.idioma,
        model: VOZ.modelo,
        audio_format: 'mp3',
      }),
    })
    if (res.ok) {
      const corpo = (await res.json()) as {
        audio_data: string
        speech_marks: { chunks: { start_time: number; end_time: number; start: number }[] }
      }
      // [início em ms, fim em ms, índice do primeiro caractere da palavra]
      const marcas = corpo.speech_marks.chunks.map((c) => [c.start_time, c.end_time, c.start])
      writeFileSync(join(WEB, `${chave}.mp3`), Buffer.from(corpo.audio_data, 'base64'))
      writeFileSync(join(WEB, `${chave}.json`), JSON.stringify(marcas))
      return
    }
    // 402 e 403 são cota ou plano: parar, sem insistir.
    if ((res.status === 429 || res.status >= 500) && tentativa < 30) {
      const espera = Number(res.headers.get('retry-after')) || Math.min(tentativa, 10)
      await new Promise((r) => setTimeout(r, espera * 1000))
      continue
    }
    const erro = (await res.json().catch(() => ({}))) as { error?: { code?: string } }
    throw new Error(`${chave}: HTTP ${res.status} ${erro.error?.code ?? ''}`)
  }
}

if (!process.argv.includes('--contar')) {
  mkdirSync(WEB, { recursive: true })
  mkdirSync(APP, { recursive: true })
  if (faltam.length > 0) {
    const segredo = chaveDaApi()
    const fila = [...faltam]
    let feitas = 0
    const trabalhar = async () => {
      for (let item = fila.shift(); item; item = fila.shift()) {
        await gerar(item[0], item[1], segredo)
        if (++feitas % 50 === 0) console.log(`${feitas}/${faltam.length}`)
      }
    }
    // um pedido de cada vez: o plano grátis limita a taxa
    await trabalhar()
  }
  // o que sobrou de outra voz ou de um texto antigo não vai no build
  for (const pasta of [WEB, APP]) {
    for (const nome of readdirSync(pasta)) {
      const [chave = '', tipo] = nome.split('.')
      if ((tipo === 'mp3' || tipo === 'json') && !falas.has(chave)) rmSync(join(pasta, nome))
    }
  }
  for (const chave of falas.keys()) {
    for (const nome of [`${chave}.mp3`, `${chave}.json`]) copyFileSync(join(WEB, nome), join(APP, nome))
  }
  console.log('áudio pronto na web e no app')
}
