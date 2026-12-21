import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { manifest } from '../../../pwa.config'

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const PNG_SIGNATURE = '89504e470d0a1a0a'

/** Largura e altura gravadas no cabeçalho (IHDR) de um PNG. */
function pngSize(file: string): { width: number; height: number } {
  const bytes = readFileSync(file)
  expect(bytes.subarray(0, 8).toString('hex'), `${file} não é PNG`).toBe(PNG_SIGNATURE)
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }
}

describe('manifesto do app', () => {
  it('PWA-01 o manifesto dá nome ao app, abre em /app e em tela própria', () => {
    expect(manifest.name).toBe('Pawnly')
    expect(manifest.short_name).toBe('Pawnly')
    expect(manifest.start_url).toBe('/app')
    expect(manifest.scope).toBe('/')
    expect(manifest.display).toBe('standalone')
    expect(manifest.lang).toBe('pt-BR')
  })

  it('PWA-01 há ícones PNG de 192 e de 512, do próprio repositório e com o tamanho declarado', () => {
    const icons = manifest.icons ?? []
    expect(icons.map((icon) => icon.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']))
    for (const icon of icons) {
      expect(icon.type).toBe('image/png')
      // Caminho da própria origem: nenhuma imagem vem de fora (N4).
      expect(icon.src).toMatch(/^\/icons\/[a-z0-9-]+\.png$/)
      const file = join(WEB, 'public', icon.src)
      expect(existsSync(file), `${icon.src} não existe em public/`).toBe(true)
      const { width, height } = pngSize(file)
      expect(`${width}x${height}`).toBe(icon.sizes)
    }
  })

  it('PWA-01 o ícone de 192 e um de 512 valem para qualquer uso, não só como máscara', () => {
    const plain = (manifest.icons ?? []).filter((icon) => icon.purpose === undefined || icon.purpose === 'any')
    expect(plain.map((icon) => icon.sizes).sort()).toEqual(['192x192', '512x512'])
  })

  it('PWA-01 as cores do manifesto são o chão dos tokens', () => {
    const tokens = readFileSync(join(WEB, 'src', 'styles', 'tokens.css'), 'utf8')
    const floor = /:root\{[^}]*--bg:(#[0-9a-f]{6})/.exec(tokens)?.[1]
    expect(floor).toBeDefined()
    expect(manifest.theme_color).toBe(floor)
    expect(manifest.background_color).toBe(floor)
  })
})
