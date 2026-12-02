/// <reference types="vitest" />
// Les tests de dates supposent le fuseau du kiosque (changement d'heure compris), quel que soit le poste ou le conteneur
process.env.TZ = 'Europe/Paris'

import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'
import { readFileSync } from 'node:fs'
import { versionDuChangelog } from './src/utils/versionChangelog'

// Version affichée dans le pied de page : une seule source, le dernier titre de CHANGELOG.md
// (à la racine du dépôt ; le Dockerfile l'y copie pour le build).
let changelog: string
try {
  changelog = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8')
} catch {
  throw new Error('CHANGELOG.md introuvable à la racine du dépôt : la version de l\'app en dépend')
}
const version = versionDuChangelog(changelog)

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  // Les tests lisent CHANGELOG.md à la racine du dépôt (hors de client/) : vite 7.3 refuse ces fichiers sans autorisation explicite.
  server: {
    fs: { allow: ['..'] },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    // Mesurée par `npm run coverage` (CI). Seuils réglés un peu sous le niveau atteint le 01/12/2026
    // (lignes 94,6 %, branches 87,6 %, fonctions 93,6 %, instructions 93,6 %) : ils empêchent de reculer.
    // À relever quand le niveau monte, jamais à baisser pour faire passer un changement.
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'json-summary'],
      thresholds: { lines: 99, branches: 97, functions: 98, statements: 99 },
    },
  },
})