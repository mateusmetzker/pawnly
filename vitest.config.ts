import { defineConfig } from 'vitest/config'

// Um projeto por camada (ver docs/desenvolvimento.md):
//   npx vitest run --project core|content|api|web
export default defineConfig({
  test: {
    projects: ['packages/core', 'packages/content', 'apps/api', 'apps/web'],
  },
})
