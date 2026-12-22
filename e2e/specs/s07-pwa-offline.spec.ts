import type { Page } from '@playwright/test'
import { type Licao, licoesNaOrdem } from '../support/conteudo'
import { expect, test } from '../support/fixtures'
import { ficarOffline, voltarOnline } from '../support/offline'
import { jogar } from '../support/tabuleiro'
import { aviso, prontoParaOffline } from './s07-apoio'

// S7: o app sem rede. Aqui "sem rede" são duas coisas juntas (ver `support/offline.ts`): o
// navegador offline e o nginx respondendo 503 a tudo. O que aparece na tela só pode ter vindo do
// que o service worker guardou no aparelho.
//
// A partida jogada sem rede (a outra metade de PWA-03) está em `s07-partida-offline.spec.ts`.

const licoes = licoesNaOrdem()
const primeira = licoes[0] as Licao

const MOTOR = '/engine/stockfish-19-lite-single'

function contador(indice: number): string {
  return `Passo ${indice + 1} de ${primeira.steps.length}`
}

/** Os caminhos de tudo o que o app guardou no aparelho. */
function guardados(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const caminhos: string[] = []
    for (const nome of await caches.keys()) {
      const cache = await caches.open(nome)
      for (const pedido of await cache.keys()) caminhos.push(new URL(pedido.url).pathname)
    }
    return caminhos
  })
}

/** A duração de cada som que a página tocou, em segundos (0,2 e não 0 quando o arquivo decodificou). */
async function ouvirSons(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const ouvidos: number[] = []
    ;(window as unknown as { sons: number[] }).sons = ouvidos
    const tocar = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      ouvidos.push(this.buffer?.duration ?? 0)
      tocar.apply(this, args)
    }
  })
}

const sons = (page: Page) => page.evaluate(() => (window as unknown as { sons: number[] }).sons)

async function concluirALicao(page: Page): Promise<void> {
  for (let indice = 0; indice < primeira.steps.length; indice++) {
    await expect(page.getByTestId('lesson-step')).toHaveText(contador(indice))
    await jogar(page, primeira.steps[indice]?.expected[0] as string)
  }
  await expect(page.getByRole('heading', { name: 'Lição concluída' })).toBeVisible()
}

test.describe('S7: o app sem rede', () => {
  test('PWA-03 a lição aberta na primeira visita continua funcionando sem rede', async ({ page, context, diario }) => {
    await ouvirSons(page)
    await page.goto(`/app/licao/${primeira.id}`)
    await expect(page.getByTestId('lesson-step')).toHaveText(contador(0))
    await prontoParaOffline(page, ['/v1/content/trail', `/v1/content/lessons/${primeira.id}`])

    await ficarOffline(context)
    // a rede caiu de verdade: o que não está no aparelho não responde
    expect(
      await page.evaluate(() =>
        fetch('/v1/health').then(
          (resposta) => `respondeu ${resposta.status}`,
          () => 'sem resposta',
        ),
      ),
    ).toBe('sem resposta')

    // reabrir a lição sem rede: a página e o conteúdo vêm do service worker
    const pagina = await page.reload()
    expect(pagina?.status()).toBe(200)
    expect(pagina?.fromServiceWorker()).toBe(true)
    await expect(aviso(page)).toBeVisible()
    await expect(page.getByRole('heading', { name: primeira.title })).toBeVisible()
    await expect(page.getByRole('grid')).toBeVisible()
    await expect(page.getByText(primeira.steps[0]?.instruction as string)).toBeVisible()

    // e a lição funciona até o fim, com o dia contado no aparelho
    await concluirALicao(page)
    await expect(page.getByTestId('lesson-streak')).toHaveText('1 dia seguido')
    // SOM-02: sem rede, um som por lance, todos decodificados do que o aparelho guardou
    await expect.poll(async () => (await sons(page)).length).toBe(primeira.steps.length)
    expect((await sons(page)).every((duracao) => duracao > 0)).toBe(true)
    expect(diario.errosDePagina).toEqual([])
  })

  test('PWA-03 a lição aberta com o app já instalado no aparelho também abre sem rede', async ({ page, context }) => {
    await page.goto('/app')
    await prontoParaOffline(page)
    // a pessoa chega à lição navegando pelo app, com o service worker já no controle
    await page.getByRole('link', { name: 'Trilha', exact: true }).click()
    await page.getByRole('link', { name: new RegExp(primeira.title) }).click()
    await expect(page.getByTestId('lesson-step')).toHaveText(contador(0))
    await prontoParaOffline(page, [`/v1/content/lessons/${primeira.id}`])

    await ficarOffline(context)
    const pagina = await page.reload()
    expect(pagina?.fromServiceWorker()).toBe(true)
    await expect(page.getByTestId('lesson-step')).toHaveText(contador(0))
    await jogar(page, primeira.steps[0]?.expected[0] as string)
    await expect(page.getByTestId('lesson-step')).toHaveText(contador(1))
  })

  test('PWA-03 sem rede, o motor da partida contra o computador sai do aparelho e responde', async ({
    page,
    context,
  }) => {
    // quem nunca abriu a tela de jogar também tem o motor: ele vem com a instalação do service worker
    await page.goto('/app')
    await prontoParaOffline(page)
    await ficarOffline(context)
    await page.reload()
    await expect(aviso(page)).toBeVisible()

    const arquivos = await page.evaluate(async (motor) => {
      const programa = await fetch(`${motor}.js`)
      const wasm = await fetch(`${motor}.wasm`)
      return {
        programa: programa.status,
        wasm: wasm.status,
        tipoDoWasm: wasm.headers.get('content-type'),
        bytesDoWasm: (await wasm.arrayBuffer()).byteLength,
      }
    }, MOTOR)
    expect(arquivos).toMatchObject({ programa: 200, wasm: 200, tipoDoWasm: 'application/wasm' })
    expect(arquivos.bytesDoWasm).toBeGreaterThan(1_000_000)

    // o Stockfish de verdade sobe num worker, sem rede, e fala UCI
    const resposta = await page.evaluate(
      (motor) =>
        new Promise<string>((resolve) => {
          const worker = new Worker(`${motor}.js`)
          const desistir = setTimeout(() => resolve('não respondeu'), 30_000)
          const terminar = (texto: string) => {
            clearTimeout(desistir)
            worker.terminate()
            resolve(texto)
          }
          worker.onmessage = (evento) => {
            if (String(evento.data).includes('uciok')) terminar('uciok')
          }
          worker.onerror = (evento) => terminar(`erro: ${evento.message}`)
          worker.postMessage('uci')
        }),
      MOTOR,
    )
    expect(resposta).toBe('uciok')
  })

  test('PWA-03 só o conteúdo fica guardado no aparelho: conta, sync, partida salva e quebra-cabeças vão sempre à rede', async ({
    page,
    context,
  }) => {
    await page.goto('/app')
    await prontoParaOffline(page, ['/v1/content/trail'])

    // pedidos às outras rotas da api, com o service worker no controle
    const outras = ['/v1/health', '/v1/auth/providers', '/v1/puzzles/next?rating=600', '/v1/me', '/v1/me/game']
    await page.evaluate(async (rotas) => {
      for (const rota of rotas) await fetch(rota).catch(() => null)
    }, outras)

    const daApi = (await guardados(page)).filter((caminho) => caminho.startsWith('/v1/'))
    expect(daApi).toContain('/v1/content/trail')
    expect(daApi.filter((caminho) => !caminho.startsWith('/v1/content/'))).toEqual([])

    // sem rede, nenhuma delas responde do aparelho
    await ficarOffline(context)
    const respostas = await page.evaluate(
      (rotas) =>
        Promise.all(
          rotas.map((rota) =>
            fetch(rota).then(
              (resposta) => `${rota} respondeu ${resposta.status}`,
              () => 'sem resposta',
            ),
          ),
        ),
      outras,
    )
    expect(respostas).toEqual(outras.map(() => 'sem resposta'))
  })

  test('PWA-04 sem rede aparece o aviso "Offline", o que já está no aparelho segue ligado e o aviso sai quando a rede volta', async ({
    page,
    context,
  }) => {
    await page.goto('/app')
    await prontoParaOffline(page, ['/v1/content/trail'])
    await expect(aviso(page)).toHaveCount(0)

    await ficarOffline(context)
    await expect(aviso(page)).toBeVisible()

    // navegar e ver a trilha já baixada não precisam de rede
    await page.getByRole('link', { name: 'Trilha', exact: true }).click()
    await expect(page.getByRole('link', { name: new RegExp(primeira.title) })).toBeVisible()
    await expect(aviso(page)).toBeVisible()

    // abrir outra tela pelo endereço e trocar um ajuste, também não
    await page.goto('/app/ajustes')
    await expect(aviso(page)).toBeVisible()
    const escuro = page.getByRole('button', { name: 'Escuro' })
    await expect(escuro).toBeEnabled()
    await escuro.click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

    await voltarOnline(context)
    await expect(aviso(page)).toHaveCount(0)
  })

  test('MAS-09 sem rede, na tela de instalar o Pip diz que o que foi baixado continua funcionando', async ({
    page,
    context,
  }) => {
    await page.goto('/app/instalar')
    await prontoParaOffline(page)
    const comRede = page
      .getByRole('status')
      .filter({ hasText: 'Instale e eu fico no seu menu de aplicativos, até sem internet.' })
    const semRede = page
      .getByRole('status')
      .filter({ hasText: 'Sem internet, mas o que você baixou continua funcionando comigo.' })
    await expect(comRede).toBeVisible()

    await ficarOffline(context)
    await expect(semRede).toBeVisible()
    await expect(comRede).toHaveCount(0)
    await expect(semRede.locator('[data-pip] svg')).toHaveAttribute('aria-hidden', 'true')

    // quem chega à tela já sem rede vê a mesma frase, e os passos continuam lá
    await page.reload()
    await expect(semRede).toBeVisible()
    await expect(page.getByRole('list', { name: 'Passo a passo' }).getByRole('listitem')).toHaveCount(3)

    await voltarOnline(context)
    await expect(comRede).toBeVisible()
  })
})
