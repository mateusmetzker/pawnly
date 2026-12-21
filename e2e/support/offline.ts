import { rmSync, writeFileSync } from 'node:fs'
import type { BrowserContext } from '@playwright/test'

/**
 * Chave de offline do e2e.
 *
 * `context.setOffline(true)` corta a rede das páginas, mas um service worker ainda poderia
 * buscar na rede. Por isso o offline aqui são duas coisas juntas: o navegador sem rede e o
 * nginx respondendo 503 a tudo enquanto existir o arquivo `/ctl/offline` (volume `e2e-ctl`,
 * dividido entre os containers `web` e `e2e`). Um teste offline só passa se a resposta vier
 * do cache do service worker.
 *
 * A chave vale para a stack inteira: use só em arquivos `*offline.spec.ts`, que rodam no
 * projeto `offline`, sozinho e em série.
 */

const CHAVE = process.env.E2E_OFFLINE_FILE ?? '/ctl/offline'

/** Tira a rede: o navegador fica offline e o nginx passa a responder 503. */
export async function ficarOffline(context: BrowserContext): Promise<void> {
  writeFileSync(CHAVE, 'offline\n')
  await context.setOffline(true)
}

/** Devolve a rede. */
export async function voltarOnline(context: BrowserContext): Promise<void> {
  limparChaveOffline()
  await context.setOffline(false)
}

/** Remove a chave do nginx, se existir. As fixtures chamam isto no fim de cada teste. */
export function limparChaveOffline(): void {
  rmSync(CHAVE, { force: true })
}
