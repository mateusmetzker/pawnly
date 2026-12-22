/**
 * Gera o áudio das aulas (lições e aberturas) pelo ElevenLabs, nas vozes de `voz.ts`:
 * `node --import tsx packages/content/scripts/gerar-voz.ts`. `--contar` só soma os caracteres que
 * faltam; `--conferir` sai 1 se faltar o áudio de alguma fala de aula de abertura (nas pastas dadas depois dele, ou nas da web e do app). Sem as vozes do
 * ElevenLabs escolhidas pelo usuário, nada é gerado. A chave vem de `ELEVENLABS_API_KEY` ou de
 * `~/.config/pawnly/elevenlabs.key` e nunca é impressa. Cada fala vira `<chave>.mp3` e
 * `<chave>.json` (tempo de cada palavra); o que já existe não é gerado de novo. Fora do git.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadContent } from '../src/load'
import { falar } from './elevenlabs'
import { falasDasAberturas, falasSemAudio } from './falas-abertura'
import { podeGerar, vozDaChave } from './voz'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '../../..')
const WEB = join(RAIZ, 'apps/web/public/voz')
const APP = join(RAIZ, 'apps/mobile/assets/voz')

const conteudo = loadContent()
const falas = new Map<string, string>()

// `--conferir`: a entrega só sai com todas as falas das aulas de abertura gravadas.
if (process.argv.includes('--conferir')) {
  const exigidas = falasDasAberturas(conteudo.openings)
  // as pastas depois de `--conferir`, se houver, no lugar das da web e do app
  const dadas = process.argv.slice(process.argv.indexOf('--conferir') + 1)
  const faltando = falasSemAudio(exigidas, dadas.length > 0 ? dadas : [WEB, APP])
  console.log(`${exigidas.size} falas das aulas de abertura, ${faltando.length} sem áudio`)
  for (const { chave, texto } of faltando) console.log(`- ${chave}: ${texto}`)
  process.exit(faltando.length === 0 ? 0 : 1)
}

for (const [chave, texto] of falasDasAberturas(conteudo.openings)) falas.set(chave, texto)
for (const licao of Object.values(conteudo.lessons)) {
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
  const arquivo = join(homedir(), '.config/pawnly/elevenlabs.key')
  const chave = process.env.ELEVENLABS_API_KEY ?? (existsSync(arquivo) ? readFileSync(arquivo, 'utf8') : '')
  if (!chave.trim()) throw new Error(`sem chave: defina ELEVENLABS_API_KEY ou crie ${arquivo}`)
  return chave.trim()
}

async function gerar(chave: string, texto: string, segredo: string): Promise<void> {
  const { mp3, marcas } = await falar(texto, vozDaChave(chave, texto), segredo)
  writeFileSync(join(WEB, `${chave}.mp3`), mp3)
  writeFileSync(join(WEB, `${chave}.json`), JSON.stringify(marcas))
}

if (!process.argv.includes('--contar')) {
  mkdirSync(WEB, { recursive: true })
  mkdirSync(APP, { recursive: true })
  if (faltam.length > 0) {
    if (!faltam.every(([chave, texto]) => podeGerar(vozDaChave(chave, texto))))
      throw new Error('as vozes do ElevenLabs ainda não foram escolhidas (voz.ts): nada é gerado')
    const segredo = chaveDaApi()
    const fila = [...faltam]
    let feitas = 0
    const trabalhar = async () => {
      for (let item = fila.shift(); item; item = fila.shift()) {
        await gerar(item[0], item[1], segredo)
        if (++feitas % 50 === 0) console.log(`${feitas}/${faltam.length}`)
      }
    }
    // poucos pedidos juntos, dentro do limite do plano; o 429 espera e repete
    await Promise.all(Array.from({ length: 5 }, trabalhar))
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
