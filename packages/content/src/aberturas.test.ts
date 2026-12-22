import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { marcasDoAlinhamento } from '../scripts/elevenlabs'
import { falasDasAberturas, falasSemAudio } from '../scripts/falas-abertura'
import { comFalas } from '../scripts/roteiro-abertura'
import { chaveDaFala, podeGerar } from '../scripts/voz'
import { loadContent } from './load'

const content = loadContent()
const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '../../..')

describe('falas das aulas de abertura', () => {
  it('AB-11 a voz de cada lance e de cada fala da aula é a do texto dela', () => {
    let falas = 0
    for (const opening of content.openings) {
      for (const variation of opening.variations) {
        const where = `${opening.id}/${variation.id}`
        for (const node of variation.line) {
          expect(node.voz, where).toBe(chaveDaFala(node.why))
          falas++
        }
        expect(variation.aula.ideias.length, where).toBe(variation.keyIdeas.length)
        for (const fala of [variation.aula.abre, ...variation.aula.ideias]) {
          expect(fala.voz, where).toBe(chaveDaFala(fala.texto))
          expect(fala.texto.length, where).toBeLessThanOrEqual(260)
        }
      }
      // o JSON no repositório é o que o gerador escreve: nada ficou desatualizado
      expect(comFalas(opening), opening.id).toEqual(opening)
    }
    expect(falas).toBeGreaterThan(300)
  })

  it('AB-09 uma fala sem um dos arquivos, numa das pastas, reprova a conferência e é apontada', () => {
    const [web, app] = [mkdtempSync(join(tmpdir(), 'voz-web-')), mkdtempSync(join(tmpdir(), 'voz-app-'))]
    const falas = new Map([
      ['aaaaaaaaaaaa', 'Pronta.'],
      ['bbbbbbbbbbbb', 'Sem as marcas no app.'],
    ])
    for (const pasta of [web, app]) {
      for (const nome of ['aaaaaaaaaaaa.mp3', 'aaaaaaaaaaaa.json', 'bbbbbbbbbbbb.mp3']) {
        writeFileSync(join(pasta, nome), '')
      }
    }
    writeFileSync(join(web, 'bbbbbbbbbbbb.json'), '')
    expect(falasSemAudio(falas, [web, app])).toEqual([{ chave: 'bbbbbbbbbbbb', texto: 'Sem as marcas no app.' }])
    writeFileSync(join(app, 'bbbbbbbbbbbb.json'), '')
    expect(falasSemAudio(falas, [web, app])).toEqual([])
    // todas as falas das aberturas entram na conferência
    const exigidas = falasDasAberturas(content.openings)
    for (const variation of content.openings.flatMap((o) => o.variations)) {
      expect(exigidas.has(variation.aula.abre.voz)).toBe(true)
      for (const node of variation.line) expect(exigidas.has(node.voz)).toBe(true)
    }
  })

  it('AD-009 só uma voz do ElevenLabs escolhida é gerada, e o tempo das palavras vem do alinhamento', () => {
    expect(podeGerar({ id: 'x', idioma: 'pt-BR', modelo: 'y', aprovada: true })).toBe(false)
    expect(podeGerar({ provedor: 'elevenlabs', id: 'x', idioma: 'pt', modelo: 'y', aprovada: false })).toBe(false)
    expect(podeGerar({ provedor: 'elevenlabs', id: 'x', idioma: 'pt', modelo: 'y', aprovada: true })).toBe(true)
    const characters = [...'Oi, Pip']
    const tempos = characters.map((_, i) => i / 10)
    expect(
      marcasDoAlinhamento({
        characters,
        character_start_times_seconds: tempos,
        character_end_times_seconds: tempos.map((t) => t + 0.1),
      }),
    ).toEqual([
      [0, 300, 0],
      [400, 700, 4],
    ])
  })

  it('AB-09 os scripts de entrega conferem o áudio antes de construir', () => {
    const conferir = 'gerar-voz.ts --conferir'
    const live = readFileSync(join(RAIZ, 'scripts/live-up.sh'), 'utf8')
    expect(live.indexOf(conferir)).toBeGreaterThan(0)
    expect(live.indexOf(conferir)).toBeLessThan(live.indexOf('[@]}" build'))
    const mobile = readFileSync(join(RAIZ, 'scripts/mobile.sh'), 'utf8')
    const release = mobile.slice(mobile.indexOf('  release)'))
    expect(release.indexOf(conferir)).toBeGreaterThan(0)
    expect(release.indexOf(conferir)).toBeLessThan(release.indexOf('flutter build apk'))
  })
})
