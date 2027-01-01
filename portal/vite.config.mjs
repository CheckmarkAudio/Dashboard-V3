import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
export default defineConfig({
  resolve: { dedupe: ['react', 'react-dom'] },
  cacheDir: '../../node_modules/.vite-clients',
  root: fileURLToPath(new URL('web', import.meta.url)),
  plugins: [react()],
  envPrefix: [],
  define: { 'import.meta.env.STUDIO_SITE': 'true' },
  build: { outDir: '../out', emptyOutDir: true },
  server: { port: 5271, proxy: { '/v1': 'http://127.0.0.1:5272' } },
})
