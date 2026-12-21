import type { Page } from '@playwright/test'
import { expect, test } from '../support/fixtures'
import { casa, pecaEm } from '../support/tabuleiro'
import { medirAte, tempoMedido } from '../support/tempo'
import {
  abrir,
  atual,
  capturar,
  ganhoEsperado,
  irAte,
  pecasDoFen,
  pecasNaTela,
  proximo,
  type QuebraCabeca,
  quebraCabecas,
  rating,
  resolver,
  vezDe,
} from './s03-apoio'

// S3: um convidado resolve quebra-cabeças do banco do Lichess e vê o rating mudar.
// Os lances vêm do conteúdo do checkout, pelo id que a tela mostra.

const FRASE_DO_ERRO = 'Não foi dessa vez, tente de novo.'

/**
 * Faz um lance legal que não é o da solução e espera a tela contar o erro.
 * Um lance diferente que dê mate vale como certo (regra do Lichess); aí o
 * teste passa para o próximo quebra-cabeça e tenta de novo.
 */
async function errarUmLance(page: Page): Promise<{ puzzle: QuebraCabeca; origem: string; peca: string }> {
  let puzzle = await atual(page)
  for (let tentativa = 0; tentativa < 15; tentativa++) {
    const certo = puzzle.solution[0] as string
    const origem = certo.slice(0, 2)
    const peca = pecasDoFen(puzzle.fen)[origem] as string
    // peão a uma casa da promoção abre o seletor de peça: fica para outro quebra-cabeça
    const promove = peca.endsWith('p') && (origem.endsWith('7') || origem.endsWith('2'))
    if (!promove) {
      await casa(page, origem).click()
      const destinos = await page
        .locator('[data-dest]')
        .evaluateAll((nos) => nos.map((no) => no.getAttribute('data-dest')))
      const outro = destinos.find((destino) => destino !== null && destino !== certo.slice(2, 4))
      if (outro) {
        await casa(page, outro).click()
        const erros = page.getByTestId('puzzle-misses')
        const resolveu = page.getByTestId('puzzle-delta')
        await expect(erros.filter({ hasText: 'Erros: 1' }).or(resolveu)).toBeVisible()
        if ((await erros.innerText()) === 'Erros: 1') return { puzzle, origem, peca }
      } else {
        await page.keyboard.press('Escape')
      }
    }
    puzzle = await proximo(page, puzzle)
  }
  throw new Error('não achei um quebra-cabeça com um lance errado para jogar')
}

/** Deixa o convidado com rating 792 (a 8 pontos do nível 2): 8 quebra-cabeças muito difíceis já resolvidos no aparelho. */
async function comRating792(page: Page): Promise<void> {
  await page.goto('/app')
  await expect(page.getByTestId('streak-count')).toBeVisible()
  await page.evaluate(async () => {
    const pedido = indexedDB.open('pawnly-guest')
    const banco = await new Promise<IDBDatabase>((ok, falha) => {
      pedido.onsuccess = () => ok(pedido.result)
      pedido.onerror = () => falha(pedido.error)
    })
    const agora = Date.now()
    const hoje = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora)
    const tx = banco.transaction('events', 'readwrite')
    for (let indice = 0; indice < 8; indice++) {
      tx.objectStore('events').put({
        id: `0000000${indice}-0000-4000-8000-000000000000`,
        kind: 'puzzle.solved',
        payload: { puzzleId: `semente${indice}`, puzzleRating: 4000, misses: 0, hintUsed: false },
        occurredAt: new Date(agora - (8 - indice) * 1000).toISOString(),
        localDate: hoje,
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
        synced: 0,
      })
    }
    await new Promise<void>((ok, falha) => {
      tx.oncomplete = () => ok()
      tx.onerror = () => falha(tx.error)
    })
    banco.close()
  })
}

test.describe('S3: quebra-cabeças', () => {
  test.beforeAll(() => {
    expect(quebraCabecas().length, 'o conteúdo precisa de 500 quebra-cabeças ou mais').toBeGreaterThanOrEqual(500)
  })

  test('PUZ-06 o convidado resolve 3 quebra-cabeças e vê o rating mudar a cada um', async ({
    page,
    diario,
  }, testInfo) => {
    await page.goto('/app')
    await page.getByRole('link', { name: /Quebra-cabeça do dia/ }).click()
    await expect(page).toHaveURL(/\/app\/quebra-cabecas$/)
    await expect(page.getByRole('grid')).toBeVisible()
    expect(await rating(page)).toBe(600)

    const vistos: string[] = []
    let puzzle = await atual(page)
    for (let rodada = 0; rodada < 3; rodada++) {
      const antes = await rating(page)
      expect(vistos).not.toContain(puzzle.id)
      vistos.push(puzzle.id)
      // PUZ-05: a dificuldade fica a até 100 pontos do rating da pessoa
      expect(Math.abs(puzzle.rating - antes)).toBeLessThanOrEqual(100)

      await resolver(page, puzzle)
      const ganho = ganhoEsperado(antes, puzzle.rating)
      await expect(page.getByTestId('puzzle-delta')).toHaveText(`+${ganho}`)
      await expect(page.getByTestId('puzzle-rating')).toHaveText(String(antes + ganho))
      if (rodada === 0) await capturar(page, testInfo, 'resolvido')
      if (rodada < 2) puzzle = await proximo(page, puzzle)
    }
    expect(await rating(page)).toBeGreaterThan(600)
    await expect(page.getByTestId('puzzle-recents').locator('.les')).toHaveCount(3)

    // o rating está no aparelho: recarregar não muda nada
    const final = await rating(page)
    await page.reload()
    await expect(page.getByTestId('puzzle-rating')).toHaveText(String(final))

    // e a atividade contou o dia
    await page.goto('/app')
    await expect(page.getByTestId('streak-count')).toHaveText('1')
    await expect(page.locator('.home-streak').getByText('Meta de hoje cumprida')).toBeVisible()
    await expect(page.getByRole('link', { name: /Quebra-cabeça do dia/ })).toContainText(`Seu rating: ${final}`)

    expect(diario.errosDePagina).toEqual([])
    expect(diario.errosDeConsole).toEqual([])
  })

  test('PUZ-01 a tela mostra a posição, de quem é a vez e o objetivo quando há um', async ({ page }, testInfo) => {
    await abrir(page)
    const comObjetivo = await irAte(page, (item) => item.goal !== null, 'quebra-cabeça com objetivo de mate')
    await expect(page.getByRole('heading', { name: 'Quebra-cabeça' })).toBeVisible()
    await expect(page.getByTestId('puzzle-task')).toHaveText(
      `${vezDe(comObjetivo)} · Mate em ${comObjetivo.goal?.moves}`,
    )
    expect(await pecasNaTela(page)).toEqual(pecasDoFen(comObjetivo.fen))
    await expect(page.getByRole('grid', { name: `Quebra-cabeça, ${vezDe(comObjetivo)}` })).toBeVisible()
    await capturar(page, testInfo, 'jogando')

    const semObjetivo = await irAte(page, (item) => item.goal === null, 'quebra-cabeça sem objetivo declarado')
    await expect(page.getByTestId('puzzle-task')).toHaveText(vezDe(semObjetivo))
    expect(await pecasNaTela(page)).toEqual(pecasDoFen(semObjetivo.fen))
  })

  test('PUZ-02 depois do lance certo o adversário responde em até 700 ms e a tela espera o próximo lance', async ({
    page,
  }) => {
    await abrir(page)
    const puzzle = await irAte(page, (item) => item.solution.length >= 3, 'quebra-cabeça com mais de um lance')
    const [primeiro, resposta, segundo] = puzzle.solution as [string, string, string]

    // o tempo é medido dentro da página: do toque no destino até a resposta aparecer no tabuleiro
    await medirAte(page, '[data-testid="puzzle"][data-ply="2"]', '')
    await casa(page, primeiro.slice(0, 2)).click()
    await casa(page, primeiro.slice(2, 4)).click()
    const promocao = { q: 'Dama', r: 'Torre', b: 'Bispo', n: 'Cavalo' }[primeiro.charAt(4)]
    if (promocao) await page.getByRole('button', { name: promocao, exact: true }).click()
    const ms = await tempoMedido(page)
    expect(ms).toBeGreaterThan(0)
    expect(ms).toBeLessThanOrEqual(700)

    // a resposta do adversário está no tabuleiro e a vez voltou para a pessoa
    expect(await pecaEm(page, resposta.slice(2, 4))).not.toBeNull()
    expect(await pecaEm(page, resposta.slice(0, 2))).toBeNull()
    await expect(page.getByTestId('puzzle')).toHaveAttribute('data-phase', 'your_turn')
    await expect(page.getByTestId('puzzle-delta')).toHaveCount(0)

    // o lance seguinte entra e a linha continua até o fim
    await casa(page, segundo.slice(0, 2)).click()
    await casa(page, segundo.slice(2, 4)).click()
    const outraPromocao = { q: 'Dama', r: 'Torre', b: 'Bispo', n: 'Cavalo' }[segundo.charAt(4)]
    if (outraPromocao) await page.getByRole('button', { name: outraPromocao, exact: true }).click()
    await expect(page.getByTestId('puzzle')).not.toHaveAttribute('data-ply', '2')
  })

  test('PUZ-03 o lance errado mostra a frase, devolve a peça e conta um erro', async ({ page }, testInfo) => {
    await abrir(page)
    await expect(page.getByTestId('puzzle-misses')).toHaveText('Erros: 0')
    const { puzzle, origem, peca } = await errarUmLance(page)

    await expect(page.getByText(FRASE_DO_ERRO)).toBeVisible()
    await expect(page.getByTestId('puzzle-misses')).toHaveText('Erros: 1')
    // a peça voltou e a posição é a mesma de antes
    expect(await pecaEm(page, origem)).toBe(peca)
    expect(await pecasNaTela(page)).toEqual(pecasDoFen(puzzle.fen))
    expect((await atual(page)).id).toBe(puzzle.id)
    await capturar(page, testInfo, 'errou')
  })

  test('MAS-04 no lance errado aparece o Pip errou com a frase, sem penalidade', async ({ page }) => {
    await abrir(page)
    const { puzzle } = await errarUmLance(page)
    const balao = page.getByRole('status').filter({ hasText: FRASE_DO_ERRO })
    await expect(balao).toBeVisible()
    await expect(balao.locator('[data-pip="errou"] svg')).toHaveAttribute('aria-hidden', 'true')
    expect(await rating(page)).toBe(600)

    // o lance certo continua valendo, o quebra-cabeça conta e o rating não cai
    await resolver(page, puzzle)
    await expect(page.getByTestId('puzzle-delta')).toHaveText('+0')
    await expect(page.getByTestId('puzzle-rating')).toHaveText('600')
    await expect(page.locator('[data-pip="errou"]')).toHaveCount(0)
  })

  test('MAS-03 ao resolver aparece o Pip feliz com uma frase curta', async ({ page }) => {
    const puzzle = await abrir(page)
    await expect(page.locator('[data-pip="feliz"]')).toHaveCount(0)
    await resolver(page, puzzle)
    const balao = page.getByRole('status').filter({ has: page.locator('[data-pip="feliz"]') })
    await expect(balao).toBeVisible()
    const frase = (await balao.innerText()).trim()
    expect(frase.length).toBeGreaterThan(0)
    expect(frase.length).toBeLessThanOrEqual(100)
    await expect(balao.locator('svg')).toHaveAttribute('aria-hidden', 'true')
  })

  test('PUZ-04 a dica destaca a peça a mover e o quebra-cabeça fica resolvido com ajuda', async ({
    page,
  }, testInfo) => {
    const puzzle = await abrir(page)
    const origem = (puzzle.solution[0] as string).slice(0, 2)
    await expect(page.locator(`[data-hl="${origem}"]`)).toHaveCount(0)

    await page.getByRole('button', { name: 'Dica' }).click()
    await expect(page.locator('[data-hl]')).toHaveCount(1)
    await expect(page.locator(`[data-hl="${origem}"]`)).toHaveCount(1)
    await expect(page.getByRole('status').filter({ hasText: `Dica: mova a peça de ${origem}` })).toBeVisible()
    await capturar(page, testInfo, 'dica')

    await resolver(page, puzzle)
    await expect(page.getByText('Resolvido com ajuda. A dica também ensina.')).toBeVisible()
    await expect(page.getByTestId('puzzle-delta')).toHaveText('+0')
    await expect(page.getByTestId('puzzle-rating')).toHaveText('600')
    await expect(page.getByTestId('puzzle-recents')).toContainText('resolvido com ajuda')
  })

  test('PUZ-05 a conta nova começa em 600 e recebe quebra-cabeças a até 100 pontos do rating', async ({ page }) => {
    const pedidos: URL[] = []
    page.on('request', (request) => {
      if (request.url().includes('/v1/puzzles/next')) pedidos.push(new URL(request.url()))
    })
    const primeiro = await abrir(page)
    await expect(page.getByTestId('puzzle-rating')).toHaveText('600')
    expect(pedidos).toHaveLength(1)
    expect(pedidos[0]?.searchParams.get('rating')).toBe('600')
    expect(pedidos[0]?.searchParams.get('count')).toBe('20')
    expect(primeiro.rating).toBeGreaterThanOrEqual(500)
    expect(primeiro.rating).toBeLessThanOrEqual(700)

    // o lote inteiro que a api entrega respeita a janela, e não repete o que a pessoa já resolveu
    const resposta = await page.request.get(`/v1/puzzles/next?rating=600&exclude=${primeiro.id}`)
    expect(resposta.status()).toBe(200)
    const lote = ((await resposta.json()) as { puzzles: QuebraCabeca[] }).puzzles
    expect(lote).toHaveLength(20)
    for (const item of lote) {
      expect(Math.abs(item.rating - 600)).toBeLessThanOrEqual(100)
      expect(item.id).not.toBe(primeiro.id)
    }
    expect((await page.request.get('/v1/puzzles/next?rating=599')).status()).toBe(400)
  })

  test('PUZ-07 cada quebra-cabeça traz a fonte e a licença, e a tela as mostra', async ({ page }) => {
    const puzzle = await abrir(page)
    await expect(page.getByTestId('puzzle-source')).toHaveText('Fonte: Lichess · CC0')
    const resposta = await page.request.get('/v1/puzzles/next?rating=600')
    for (const item of ((await resposta.json()) as { puzzles: QuebraCabeca[] }).puzzles) {
      expect(item.source).toBe('lichess')
      expect(item.license).toBe('CC0-1.0')
      expect(item.sourceUrl).toBe(`https://lichess.org/training/${item.id}`)
    }
    expect(puzzle.sourceUrl).toBe(`https://lichess.org/training/${puzzle.id}`)
  })

  test('UI-06 a tela do quebra-cabeça cabe em 320 px de largura, sem rolagem horizontal', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    const puzzle = await abrir(page)
    const sobra = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(await sobra()).toBe(0)
    // resolvido, com a variação do rating, a frase do Pip e a lista de recentes na tela
    await resolver(page, puzzle)
    await expect(page.getByTestId('puzzle-recents')).toBeVisible()
    expect(await sobra()).toBe(0)
  })

  test('MAS-06 o acerto que sobe a pessoa de nível mostra o Pip de coroa', async ({ page }, testInfo) => {
    await comRating792(page)
    const puzzle = await abrir(page)
    await expect(page.getByTestId('puzzle-rating')).toHaveText('792')
    expect(Math.abs(puzzle.rating - 792)).toBeLessThanOrEqual(100)
    await expect(page.locator('[data-pip="vitoria"]')).toHaveCount(0)

    await resolver(page, puzzle)
    expect(await rating(page)).toBeGreaterThanOrEqual(800)
    const comemoracao = page.locator('.celeb')
    await expect(comemoracao.getByRole('status')).toHaveText('Você subiu para o nível 2, Curioso. Que conquista!')
    await expect(comemoracao.locator('[data-pip="vitoria"] svg')).toHaveAttribute('aria-hidden', 'true')
    await capturar(page, testInfo, 'subiu-de-nivel')

    await comemoracao.getByRole('button', { name: 'Continuar' }).click()
    await expect(page.locator('.celeb')).toHaveCount(0)
  })
})
