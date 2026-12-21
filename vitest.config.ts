import { defineConfig } from 'vitest/config'

// Um projeto por camada (ver .specs/STATE.md, Testing):
//   npx vitest run --project core|content|api|web
export default defineConfig({
  test: {
    projects: ['packages/core', 'packages/content', 'apps/api', 'apps/web'],
  },
})
