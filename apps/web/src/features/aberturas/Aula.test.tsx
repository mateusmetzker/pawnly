import { montarAulaDeAbertura, sanPtBr } from '@pawnly/core'
import { act, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { store } from '../../lib/store'
import { pieceOn, renderApp } from '../../test/harness'
import type { Meios, Tocador } from '../trilha/aula/controlador'
import { fixtureVariation, openingsContent } from './test-fixture'

/** A voz falsa: cada fala carregada vira um tocador que o teste termina quando quer. */
const voz = vi.hoisted(() => ({
  modo: 'audio' as 'audio' | 'aparelho' | 'nada',
  tocadores: [] as { voz: string; audio: Tocador & { pausado: boolean } }[],
  aparelho: [] as string[],
}))

vi.mock('../trilha/aula/meios', () => ({
  guardarParaSemRede: () => {},
  meiosDoNavegador: {
    async carregar(nome: string) {
      if (voz.modo !== 'audio') return null
      const audio = {
        pausado: false,
        currentTime: 0,
        onended: null as (() => void) | null,
        async play() {
          this.pausado = false
        },
        pause() {
          this.pausado = true
        },
      }
      voz.tocadores.push({ voz: nome, audio })
      return { audio, marcas: [] }
    },
    falarNoAparelho(texto: string) {
      if (voz.modo !== 'aparelho') return null
      voz.aparelho.push(texto)
      return () => {}
    },
  } satisfies Meios,
}))

beforeEach(() => {
  localStorage.clear()
  voz.modo = 'audio'
  voz.tocadores = []
  voz.aparelho = []
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const GIUOCO = fixtureVariation('italiana', 'giuoco-piano')
const HUNGARA = fixtureVariation('italiana', 'hungara')
const PASSOS = montarAulaDeAbertura(GIUOCO) ?? []

async function abrir(path = '/app/aberturas/italiana?variacao=giuoco-piano') {
  const app = await renderApp(path, { content: openingsContent() })
  await screen.findByTestId('aula-variacao')
  return app
}

const legenda = () => screen.getByTestId('aula-legenda').textContent?.trim()
const seta = () => document.querySelector('[data-seta]')?.getAttribute('data-seta') ?? null
const botao = (name: string) => screen.getByRole('button', { name })
const falando = () => voz.tocadores.at(-1)

/** Espera a fala do passo `indice` começar a tocar. */
async function tocando(indice: number) {
  await waitFor(() => expect(falando()?.voz).toBe(PASSOS[indice]?.fala.voz))
  await waitFor(() => expect(legenda()).toBe(PASSOS[indice]?.fala.texto))
}

/** O áudio da fala atual acaba. */
async function acabar() {
  await act(async () => falando()?.audio.onended?.())
}

describe('aula antes do treino', () => {
  it('AB-01 abrir a abertura mostra a aula da variação sorteada, na fala de abertura, sem gravar treino', async () => {
    await abrir('/app/aberturas/italiana')
    const nome = screen.getByTestId('aula-variacao').textContent
    const variacao = openingsContent().openings[0]?.variations.find((v) => nome === `Variação: ${v.name}`)
    expect(variacao).toBeDefined()
    await waitFor(() => expect(legenda()).toBe(variacao?.aula.abre.texto))
    expect(falando()?.voz).toBe(variacao?.aula.abre.voz)
    expect(pieceOn('e2')).toBe('wp')
    expect(seta()).toBeNull()
    expect(botao('Pular para o treino')).toBeEnabled()
    expect(botao('Escolher a variação')).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Treinar esta variação' })).not.toBeInTheDocument()
    expect((await store.listPending()).map((e) => e.kind)).toEqual([])
  })

  it('AB-02 "Pular para o treino" começa o treino da mesma variação da aula', async () => {
    const app = await abrir('/app/aberturas/italiana')
    const nome = screen.getByTestId('aula-variacao').textContent
    await app.user.click(botao('Pular para o treino'))
    expect((await screen.findByTestId('opening-variation')).textContent).toBe(nome)
    const [inicio] = (await store.listPending()).filter((e) => e.kind === 'opening.training_started')
    expect(inicio?.payload).toMatchObject({ openingId: 'italiana', chosen: false })
  })

  it('AB-36 o Pip da aula tem a boca na altura da arte nova', async () => {
    await abrir()
    await waitFor(() => expect(document.querySelector('.aula-pip .boca')).not.toBeNull())
    expect(document.querySelector('.aula-pip .boca')).toHaveAttribute('cy', '40.8')
  })

  it('AB-04 a aula avança um lance por fala, com o tabuleiro depois do lance, a seta e o porquê na legenda', async () => {
    await abrir()
    await tocando(0)
    await acabar()
    await tocando(1)
    expect(legenda()).toBe(GIUOCO.line[0]?.why)
    expect(pieceOn('e4')).toBe('wp')
    expect(pieceOn('e2')).toBeNull()
    expect(seta()).toBe('e2e4')
    await acabar()
    await tocando(2)
    expect(legenda()).toBe(GIUOCO.line[1]?.why)
    expect(pieceOn('e5')).toBe('bp')
    expect(seta()).toBe('e7e5')
    expect(screen.getByTestId('aula-passo')).toHaveTextContent(`1... ${sanPtBr('e5')}`)
  })

  it('AB-05 depois dos lances vêm as ideias-chave e "Treinar esta variação" treina a mesma variação', async () => {
    const app = await abrir()
    for (let indice = 0; indice <= GIUOCO.line.length; indice++) {
      await tocando(indice)
      expect(screen.queryByRole('button', { name: 'Treinar esta variação' })).not.toBeInTheDocument()
      await acabar()
    }
    const primeira = GIUOCO.line.length + 1
    await tocando(primeira)
    expect(legenda()).toBe(GIUOCO.aula.ideias[0]?.texto)
    await acabar()
    await tocando(primeira + 1)
    expect(legenda()).toBe(GIUOCO.aula.ideias[1]?.texto)
    expect(pieceOn('c3')).toBe('wp')
    await app.user.click(botao('Treinar esta variação'))
    expect(await screen.findByTestId('opening-variation')).toHaveTextContent('Variação: Giuoco Piano')
    expect(pieceOn('e2')).toBe('wp')
  })

  it('AB-06 pausar para, repetir rediz, voltar e avançar um lance levam o tabuleiro junto', async () => {
    const app = await abrir()
    await tocando(0)
    expect(botao('Voltar um lance')).toBeDisabled()
    await app.user.click(botao('Avançar um lance'))
    await tocando(1)
    await app.user.click(botao('Avançar um lance'))
    await tocando(2)
    expect(pieceOn('e5')).toBe('bp')

    await app.user.click(botao('Pausar'))
    expect(falando()?.audio.pausado).toBe(true)
    // parada, a fila não anda
    await new Promise((r) => setTimeout(r, 500))
    expect(legenda()).toBe(PASSOS[2]?.fala.texto)
    await app.user.click(botao('Continuar'))
    expect(falando()?.audio.pausado).toBe(false)

    const antes = voz.tocadores.length
    await app.user.click(botao('Repetir'))
    await waitFor(() => expect(voz.tocadores.length).toBe(antes + 1))
    await tocando(2)

    await app.user.click(botao('Voltar um lance'))
    await tocando(1)
    expect(pieceOn('e5')).toBeNull()
    expect(pieceOn('e4')).toBe('wp')
    expect(seta()).toBe('e2e4')

    await app.user.click(botao('Voltar um lance'))
    await tocando(0)
    expect(pieceOn('e2')).toBe('wp')
    expect(seta()).toBeNull()
  })

  it('AB-07 sem o áudio fala a voz do aparelho', async () => {
    voz.modo = 'aparelho'
    await abrir()
    await waitFor(() => expect(voz.aparelho[0]).toBe(GIUOCO.aula.abre.texto))
    expect(screen.getByText('Voz do aparelho.')).toBeInTheDocument()
  })

  it('AB-07 sem áudio nem voz do aparelho, só a legenda, e a aula avança sozinha', async () => {
    voz.modo = 'nada'
    await abrir()
    expect(voz.aparelho).toEqual([])
    await waitFor(() => expect(legenda()).toBe(GIUOCO.line[0]?.why), { timeout: 15_000 })
    expect(pieceOn('e4')).toBe('wp')
    expect(screen.queryByText(/Voz gerada|Voz do aparelho/)).not.toBeInTheDocument()
  }, 30_000)

  it('AB-22 "Escolher a variação" mostra o nome de cada resposta e abre a aula da escolhida, também no treino', async () => {
    const app = await abrir()
    await app.user.click(botao('Escolher a variação'))
    for (const nome of ['Giuoco Piano', 'Dois Cavalos', 'Húngara'])
      expect(screen.getByRole('button', { name: new RegExp(nome) })).toBeInTheDocument()
    await app.user.click(screen.getByRole('button', { name: /Húngara/ }))
    expect(screen.getByTestId('aula-variacao')).toHaveTextContent('Variação: Húngara')
    await waitFor(() => expect(legenda()).toBe(HUNGARA.aula.abre.texto))

    await app.user.click(botao('Pular para o treino'))
    await screen.findByTestId('opening-variation')
    await app.user.click(botao('Escolher a variação'))
    const lista = screen.getByRole('region', { name: 'Variações do repertório' })
    await app.user.click(within(lista).getByRole('button', { name: /Dois Cavalos/ }))
    expect(await screen.findByTestId('aula-variacao')).toHaveTextContent('Variação: Dois Cavalos')
  })
})
