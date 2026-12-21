import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'
import { cleanup } from '@testing-library/react'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach } from 'vitest'

// O jsdom não tem matchMedia. Cada teste parte de "sem preferência": tema claro
// e movimento liberado. Quem precisar de outra resposta usa `mockMatchMedia`.
const media = new Map<string, boolean>()

export function mockMatchMedia(query: string, matches: boolean): void {
  media.set(query, matches)
}

function installMatchMedia(): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string): MediaQueryList =>
      ({
        matches: media.get(query) ?? false,
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList,
  })
}

beforeEach(() => {
  media.clear()
  installMatchMedia()
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  sessionStorage.clear()
  document.documentElement.removeAttribute('data-theme')
  // Banco novo a cada teste: nenhum progresso vaza de um teste para outro.
  globalThis.indexedDB = new IDBFactory()
})
