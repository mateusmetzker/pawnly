import { describe, expect, it } from 'vitest'
import { detectPlatform } from './platform'

const UA = {
  pixelChrome:
    'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  galaxyTablet:
    'Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  androidFirefox: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0',
  iphoneSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  iphoneChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.0.0 Mobile/15E148 Safari/604.1',
  ipadClassic:
    'Mozilla/5.0 (iPad; CPU OS 12_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1 Mobile/15E148 Safari/604.1',
  macSafari:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  windowsChrome:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  linuxFirefox: 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
  chromeOs:
    'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
}

describe('plataforma para instalar', () => {
  it('PWA-02 reconhece Android em celular, tablet e fora do Chrome', () => {
    expect(detectPlatform(UA.pixelChrome)).toBe('android')
    expect(detectPlatform(UA.galaxyTablet)).toBe('android')
    expect(detectPlatform(UA.androidFirefox)).toBe('android')
  })

  it('PWA-02 reconhece iOS no iPhone, em qualquer navegador, e no iPad', () => {
    expect(detectPlatform(UA.iphoneSafari)).toBe('ios')
    expect(detectPlatform(UA.iphoneChrome)).toBe('ios')
    expect(detectPlatform(UA.ipadClassic)).toBe('ios')
  })

  it('PWA-02 o iPad que se apresenta como Mac é iOS: o que o distingue é a tela de toque', () => {
    expect(detectPlatform(UA.macSafari, 5)).toBe('ios')
    expect(detectPlatform(UA.macSafari, 0)).toBe('desktop')
  })

  it('PWA-02 Windows, macOS, Linux e ChromeOS são computador, com ou sem tela de toque', () => {
    expect(detectPlatform(UA.windowsChrome)).toBe('desktop')
    expect(detectPlatform(UA.windowsChrome, 10)).toBe('desktop')
    expect(detectPlatform(UA.macSafari)).toBe('desktop')
    expect(detectPlatform(UA.linuxFirefox)).toBe('desktop')
    expect(detectPlatform(UA.chromeOs)).toBe('desktop')
  })

  it('PWA-02 navegador que não se identifica recebe os passos de computador', () => {
    expect(detectPlatform('')).toBe('desktop')
  })
})
