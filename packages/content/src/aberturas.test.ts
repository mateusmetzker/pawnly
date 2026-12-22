import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Opening } from '@pawnly/core'
import { describe, expect, it } from 'vitest'
import { marcasDoAlinhamento } from '../scripts/elevenlabs'
import { falasDasAberturas, falasSemAudio } from '../scripts/falas-abertura'
import { ABERTURAS_CONFERIDAS, lancesConferidos } from '../scripts/linhas'
import { comFalas } from '../scripts/roteiro-abertura'
import { chaveDaFala, podeGerar } from '../scripts/voz'
import { loadContent } from './load'
import { openingGoals, validateOpenings } from './validate/openings'
import { toOpeningList } from './views'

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

  it('AB-09 a conferência sai 1 com um arquivo faltando e 0 com todos', () => {
    const pasta = mkdtempSync(join(tmpdir(), 'voz-conferir-'))
    const chaves = [...falasDasAberturas(content.openings).keys()]
    for (const chave of chaves) {
      for (const tipo of ['mp3', 'json']) writeFileSync(join(pasta, `${chave}.${tipo}`), '')
    }
    const conferir = () =>
      spawnSync(process.execPath, ['--import', 'tsx', 'packages/content/scripts/gerar-voz.ts', '--conferir', pasta], {
        cwd: RAIZ,
        encoding: 'utf8',
      })
    expect(conferir().status).toBe(0)
    rmSync(join(pasta, `${chaves[0]}.mp3`))
    const reprovada = conferir()
    expect(reprovada.status).toBe(1)
    expect(reprovada.stdout).toContain(chaves[0])
  }, 60_000)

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

const NOVAS = [
  ['gambito-da-dama-recusado', 'Gambito da Dama Recusado', 'black'],
  ['eslava', 'Defesa Eslava', 'black'],
  ['india-do-rei', 'Índia do Rei', 'black'],
  ['contra-siciliana', 'Contra a Siciliana', 'white'],
  ['contra-francesa', 'Contra a Francesa', 'white'],
  ['contra-caro-kann', 'Contra a Caro-Kann', 'white'],
] as const

function confere(linhas: (typeof NOVAS)[number][]) {
  for (const [id, name, color] of linhas) {
    const opening = content.openings.find((item) => item.id === id)
    expect(opening, id).toMatchObject({ name, color })
    expect(opening?.variations.length, id).toBeGreaterThanOrEqual(3)
    for (const variation of opening?.variations ?? []) {
      expect(variation.aula.ideias.length, `${id}/${variation.id}`).toBeGreaterThan(0)
    }
  }
}

describe('aberturas novas', () => {
  it('AB-18 as três defesas contra 1.d4 são de Pretas, com 3 variações ou mais e aula', () => {
    confere(NOVAS.filter(([, , color]) => color === 'black'))
  })

  it('AB-21 as três "Contra a" são de Brancas, com 3 variações ou mais e aula', () => {
    confere(NOVAS.filter(([, , color]) => color === 'white'))
  })

  it('AB-19 variação nova com lance ilegal, porquê sem o lance, 5 ou 13 lances da pessoa reprova', () => {
    const eslava = content.openings.find((item) => item.id === 'eslava') as Opening
    const com = (line: { san: string; why: string }[]) =>
      comFalas({ ...eslava, variations: [{ ...(eslava.variations[0] as Opening['variations'][number]), line }] })
    const boa = (eslava.variations[0] as Opening['variations'][number]).line
    const regras = (opening: Opening) => [...validateOpenings([opening]), ...openingGoals([opening])].map((v) => v.rule)
    expect(validateOpenings(content.openings)).toEqual([])
    expect(openingGoals(content.openings)).toEqual([])
    expect(regras(com(boa.map((n, i) => (i === 3 ? { ...n, san: 'Ke2' } : n))))).toContain('line.illegal_move')
    expect(regras(com(boa.map((n, i) => (i === 3 ? { ...n, why: 'Uma boa ideia.' } : n))))).toContain(
      'why.no_reference',
    )
    // de Pretas, a pessoa joga os lances ímpares: 10 lances são 5 dela, 26 são 13
    expect(regras(com(boa.slice(0, 10)))).toContain('goal.line_length')
    const vaivem = ['Ne5', 'Ne4', 'Nf3', 'Nf6', 'Ne5', 'Ne4', 'Nf3', 'Nf6', 'Ne5', 'Ne4']
    const longa = [...boa, ...vaivem.map((san) => ({ san, why: 'O cavalo se move.' }))]
    expect(longa).toHaveLength(26)
    expect(regras(com(longa))).toContain('goal.line_length')
    expect(regras(com(longa))).not.toContain('line.illegal_move')
  })

  it('AB-20 todo lance das linhas novas foi conferido em profundidade 20 e nenhum perde 1,0 peão ou mais', () => {
    const relatorio = JSON.parse(readFileSync(join(RAIZ, 'packages/content/data/stockfish.json'), 'utf8')) as {
      profundidade: number
      perdas: Record<string, number>
    }
    expect(relatorio.profundidade).toBe(20)
    expect([...ABERTURAS_CONFERIDAS].sort()).toEqual(NOVAS.map(([id]) => id).sort())
    const lances = lancesConferidos(content.openings)
    expect(lances.length).toBeGreaterThan(250)
    for (const lance of lances) {
      const perda = relatorio.perdas[lance.chave]
      expect(perda, `${lance.onde} ${lance.san} sem conferência`).toBeDefined()
      expect(perda, `${lance.onde} ${lance.san}`).toBeLessThan(1)
    }
  })

  it('AB-24 os totais de variações da lista contam as doze aberturas', () => {
    const lista = toOpeningList(content).openings
    expect(lista).toHaveLength(12)
    expect(lista.reduce((soma, o) => soma + o.variations.length, 0)).toBe(
      content.openings.reduce((soma, o) => soma + o.variations.length, 0),
    )
    expect(lista.reduce((soma, o) => soma + o.variations.length, 0)).toBeGreaterThanOrEqual(38)
  })
})
