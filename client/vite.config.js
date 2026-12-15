import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// El .env vive en la raíz del monorepo: lo comparten Vite, el servidor y docker compose.
const envDir = fileURLToPath(new URL('..', import.meta.url))

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, envDir, '')
  const apiProxy = {
    '/api': {
      target: `http://localhost:${env.PORT || 3001}`,
      changeOrigin: true,
    },
  }

  return {
    plugins: [react()],
    envDir,
    server: { port: 5173, proxy: apiProxy },
    preview: { port: 4173, proxy: apiProxy },
  }
})
