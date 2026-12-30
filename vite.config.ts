import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The address stays as the browser sees it, because the server refuses changes sent from another site.
const worker = { target: 'http://127.0.0.1:5190', changeOrigin: false }
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // While building, "npm run dev" starts the server part next to this one. See scripts/dev.ts.
  server: { host: '127.0.0.1', port: 5180, strictPort: true, proxy: { '/api': worker, '/pictures': worker } },
})
