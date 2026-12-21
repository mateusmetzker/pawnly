import { defineConfig, devices } from '@playwright/test'

/**
 * E2E do Pawnly. Roda sempre no Docker, por `scripts/e2e-docker.sh`, na mesma rede do
 * serviço `web`: `http://localhost` é a mesma origem da api e é contexto seguro.
 *
 * Os nomes de arquivo são contrato (design, "Test strategy"):
 *
 * - `*matriz.spec.ts`: a matriz de telas. Roda nos quatro projetos de tela.
 * - `*offline.spec.ts`: só o projeto `offline`, que roda por último, sozinho e em série,
 *   porque liga uma chave que derruba a rede da stack inteira.
 * - `*motor-real.spec.ts`: joga contra o Stockfish de verdade. Só em `desktop-claro`.
 * - o resto são specs funcionais: `desktop-claro` e `mobile-escuro`.
 *
 * Cada spec começa por `sNN-`, o slice dono, e importa `test` e `expect` de
 * `../support/fixtures`.
 */

const MATRIZ = /matriz\.spec\.ts$/
const OFFLINE = /offline\.spec\.ts$/
const MOTOR_REAL = /motor-real\.spec\.ts$/

const desktop = {
  ...devices['Desktop Chrome'],
  viewport: { width: 1280, height: 800 },
}

// Celular com toque. Chromium, como os outros projetos: o que muda é a tela, o toque e o user agent.
const mobile = {
  ...devices['Pixel 7'],
  viewport: { width: 390, height: 844 },
}

const TELAS = ['desktop-claro', 'mobile-escuro', 'desktop-escuro', 'mobile-claro']

export default defineConfig({
  testDir: './specs',
  outputDir: './test-results',
  // Arquivos em paralelo, testes de um arquivo em ordem. Cada teste abre o próprio contexto.
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  // A VPS roda até cinco stacks e mais de cem containers ao mesmo tempo: folga em tudo.
  retries: 1,
  workers: 2,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    actionTimeout: 20_000,
    navigationTimeout: 45_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'desktop-claro',
      testIgnore: OFFLINE,
      use: { ...desktop, colorScheme: 'light' },
    },
    {
      name: 'mobile-escuro',
      testIgnore: [OFFLINE, MOTOR_REAL],
      use: { ...mobile, colorScheme: 'dark' },
    },
    {
      name: 'desktop-escuro',
      testMatch: MATRIZ,
      use: { ...desktop, colorScheme: 'dark' },
    },
    {
      name: 'mobile-claro',
      testMatch: MATRIZ,
      use: { ...mobile, colorScheme: 'light' },
    },
    {
      name: 'offline',
      testMatch: OFFLINE,
      // Depois de todos os outros e com um worker só. O `scripts/e2e-docker.sh` roda este
      // projeto numa segunda execução, com --no-deps; a dependência vale para quem chama
      // `playwright test` direto.
      dependencies: TELAS,
      fullyParallel: false,
      workers: 1,
      outputDir: './test-results/offline',
      use: { ...desktop, colorScheme: 'light' },
    },
  ],
})
