import path from 'node:path'
import { crx } from '@crxjs/vite-plugin'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import zip from 'vite-plugin-zip-pack'
import tailwindcss from '@tailwindcss/vite'
import manifest from './manifest.config.js'
import { name, version } from './package.json'

export default defineConfig(({ command }) => ({
  resolve: {
    alias: {
      '@': `${path.resolve(__dirname, 'src')}`,
    },
  },
  plugins: [
    tailwindcss(),
    react(),
    crx({ manifest }),
    zip({ outDir: 'release', outFileName: `crx-${name}-${version}.zip` }),
  ],
  build: {
    // En dev (serve), CRXJS gère les HTML via le manifest. Déclarer une entrée
    // HTML ici casserait son file-writer (crx:stub-input) et offscreen.html ne
    // serait pas régénéré. On réserve donc cette entrée au build de production.
    ...(command === 'build'
      ? {
          rollupOptions: {
            input: { offscreen: 'offscreen.html', app: 'app.html' },
          },
        }
      : {}),
  },
  server: {
    cors: {
      origin: [
        /chrome-extension:\/\//,
      ],
    },
  },
}))
