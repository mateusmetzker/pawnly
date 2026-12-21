import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import pwa from './pwa.config.ts'

export default defineConfig({
  plugins: [react(), VitePWA(pwa)],
  build: {
    target: 'es2022',
    sourcemap: true,
  },
  server: {
    port: 5173,
    // Mesma origem também no dev: a web só fala com `/v1` (API-01).
    proxy: { '/v1': process.env.API_ORIGIN ?? 'http://127.0.0.1:3000' },
  },
})
