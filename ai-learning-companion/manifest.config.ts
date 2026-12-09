import { defineManifest } from '@crxjs/vite-plugin'
import pkg from './package.json'

export default defineManifest(({ command }) => ({
  manifest_version: 3,
  name: pkg.name,
  description: pkg.description,
  version: pkg.version,
  icons: {
    48: 'public/logo.png',
  },
  action: {
    default_icon: {
      48: 'public/logo.png',
    },
    default_popup: 'src/popup/index.html',
  },
  // En dev, CRXJS ne régénère que les HTML déclarés dans le manifest.
  // On déclare donc offscreen.html comme page (dev uniquement) pour que son
  // loader dev soit produit. En production, l'entrée est fournie par
  // build.rollupOptions.input (vite.config.ts).
  ...(command === 'serve' ? { options_page: 'offscreen.html' } : {}),
  permissions: [
    'sidePanel',
    'tabCapture',
    'offscreen',
    'activeTab',
    'storage',
  ],
  host_permissions: [
    'http://127.0.0.1:3001/*',
    'http://localhost:3001/*',
  ],
  commands: {
    'stop-capture': {
      suggested_key: { default: 'Alt+Shift+S' },
      description: 'Arrêter la capture audio en cours',
    },
  },
  background: {
    service_worker: 'src/background.ts',
    type: 'module',
  },
  // Content script désactivé pour l'instant : le template injectait un bouton
  // flottant visible sur toutes les pages. À réactiver quand l'UI réelle sera prête.
  side_panel: {
    default_path: 'src/sidepanel/index.html',
  },
}))
