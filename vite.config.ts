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
  build: {
    target: 'es2022', chunkSizeWarningLimit: 2000,
    // Fichiers séparés pour les librairies : téléchargés en parallèle, et gardés en cache d'une mise en ligne
    // à l'autre (seul le code de l'appli change de nom quand on le modifie).
    rollupOptions: { output: { manualChunks(id: string) {
      if (!id.includes('node_modules')) return
      if (id.includes('maplibre-gl')) return 'maplibre'
      if (/node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react'
      return 'vendor'
    } } },
  },
})
