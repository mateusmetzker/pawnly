import { type RouteDef, routePath } from '@pawnly/core'
import { describe, expect, it } from 'vitest'
import { ROUTES } from '../api'
import { isAppNavigation, isLessonAudio, isOfflineContent } from './cache-rules'

const routes = Object.entries(ROUTES) as [string, RouteDef][]
const pathOf = (route: RouteDef) => routePath(route.url, { id: 'o-peao' })

describe('o que fica guardado para usar sem rede', () => {
  it('PWA-03 a trilha, as lições e as aberturas já abertas ficam guardadas', () => {
    expect(isOfflineContent('GET', '/v1/content/trail')).toBe(true)
    expect(isOfflineContent('GET', '/v1/content/lessons/o-peao')).toBe(true)
    expect(isOfflineContent('GET', '/v1/content/openings')).toBe(true)
    expect(isOfflineContent('GET', '/v1/content/openings/italiana')).toBe(true)
  })

  it('PWA-03 conta, sessão, sync, partida salva e quebra-cabeças nunca ficam guardados', () => {
    for (const path of [
      '/v1/auth/providers',
      '/v1/auth/signup',
      '/v1/auth/login',
      '/v1/auth/logout',
      '/v1/auth/google/start',
      '/v1/auth/google/callback',
      '/v1/auth/google/finish',
      '/v1/sync',
      '/v1/me',
      '/v1/me/password',
      '/v1/me/game',
      '/v1/puzzles/next',
    ]) {
      for (const method of ['GET', 'POST', 'PUT', 'DELETE']) {
        expect(isOfflineContent(method, path), `${method} ${path}`).toBe(false)
      }
    }
  })

  it('PWA-03 no contrato da api, só as rotas de conteúdo ficam guardadas', () => {
    const cached = routes.filter(([, route]) => isOfflineContent(route.method, pathOf(route))).map(([name]) => name)
    expect(cached.sort()).toEqual([
      'contentLesson',
      'contentOpening',
      'contentOpenings',
      'contentRoadmap',
      'contentTrail',
    ])
  })

  it('PWA-03 só a leitura do conteúdo é guardada, nunca um envio', () => {
    for (const method of ['POST', 'PUT', 'DELETE']) {
      expect(isOfflineContent(method, '/v1/content/trail')).toBe(false)
    }
  })
})

describe('o que abre o app sem rede', () => {
  it('PWA-03 toda rota do app abre a página guardada', () => {
    for (const path of ['/', '/app', '/app/trilha', '/app/licao/o-peao', '/app/jogar', '/privacidade', '/licencas']) {
      expect(isAppNavigation(path), path).toBe(true)
    }
  })

  it('PWA-03 a api e os arquivos não viram a página do app', () => {
    for (const path of [
      '/v1/auth/google/start',
      '/v1/auth/google/callback',
      '/v1/health',
      '/engine/Copying.txt',
      '/engine/stockfish-19-lite-single.wasm',
      '/manifest.webmanifest',
      '/sw.js',
      '/icons/pawnly-192.png',
    ]) {
      expect(isAppNavigation(path), path).toBe(false)
    }
  })
})

describe('o áudio das aulas', () => {
  it('AUL-14 só as falas em /voz/ entram no cache de áudio, sob demanda', () => {
    expect(isLessonAudio('GET', '/voz/0123456789ab.mp3')).toBe(true)
    expect(isLessonAudio('GET', '/voz/0123456789ab.json')).toBe(true)
    expect(isLessonAudio('POST', '/voz/0123456789ab.mp3')).toBe(false)
    expect(isLessonAudio('GET', '/voz/outra.mp3')).toBe(false)
    expect(isLessonAudio('GET', '/v1/content/lessons/o-peao')).toBe(false)
  })
})
