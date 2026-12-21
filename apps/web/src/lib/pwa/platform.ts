/** As plataformas que a tela "Instalar app" sabe explicar (PWA-02). */
export type Platform = 'android' | 'ios' | 'desktop'

export const PLATFORMS: readonly Platform[] = ['android', 'ios', 'desktop']

/**
 * A plataforma do aparelho, pelo user agent. O que não é Android nem iOS conta como computador.
 *
 * O iPad se apresenta como Mac desde o iPadOS 13; o que o distingue é a tela de toque, por isso
 * `maxTouchPoints` (o de `navigator`) entra junto.
 */
export function detectPlatform(userAgent: string, maxTouchPoints = 0): Platform {
  if (/android/i.test(userAgent)) return 'android'
  if (/iphone|ipad|ipod/i.test(userAgent)) return 'ios'
  if (/macintosh/i.test(userAgent) && maxTouchPoints > 1) return 'ios'
  return 'desktop'
}
