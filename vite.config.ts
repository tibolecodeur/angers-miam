import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { cpSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Site statique pour GitHub Pages (servi sous /angers-miam/ : chemins relatifs).
// Les adresses (data/) sont écrites chaque semaine par l'Action : copiées telles quelles dans dist/.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), {
    name: 'copy-data',
    closeBundle() { cpSync('data', 'dist/data', { recursive: true }) },
  }],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
})
