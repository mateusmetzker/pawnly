import { defineProject } from 'vitest/config'

export default defineProject({
  test: {
    name: 'api',
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // O PGlite leva de 2 a 4 s para subir, e a máquina pode estar carregada.
    testTimeout: 30_000,
    hookTimeout: 120_000,
  },
})
