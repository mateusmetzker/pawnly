import type { UciTransport } from './uci'

/**
 * O Stockfish num Web Worker: o arquivo do motor é o próprio script do worker
 * e busca o `.wasm` ao lado dele. Cada mensagem do worker é uma linha UCI.
 */
export class WorkerTransport implements UciTransport {
  private worker: Worker | null = null
  private lineListener: (line: string) => void = () => {}
  private errorListener: () => void = () => {}
  private broken = false

  constructor(url: string) {
    try {
      const worker = new Worker(url)
      worker.onmessage = (event: MessageEvent<unknown>) => {
        if (typeof event.data !== 'string') return
        for (const line of event.data.split('\n')) {
          const text = line.trim()
          if (text !== '') this.lineListener(text)
        }
      }
      // Script que não carrega (404, sem rede, CSP) ou erro dentro do motor.
      worker.onerror = () => this.errorListener()
      this.worker = worker
    } catch {
      // Navegador sem Worker, ou que recusou criá-lo: avisa quem escutar.
      this.broken = true
    }
  }

  post(line: string): void {
    this.worker?.postMessage(line)
  }

  onLine(listener: (line: string) => void): void {
    this.lineListener = listener
  }

  onError(listener: () => void): void {
    this.errorListener = listener
    if (this.broken) queueMicrotask(() => this.errorListener())
  }

  terminate(): void {
    this.worker?.terminate()
    this.worker = null
    this.lineListener = () => {}
    this.errorListener = () => {}
  }
}
