import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// R-10 (docs/risques.md) : l'image du serveur n'est construite qu'avec un code qui passe le contrôle des types. Le build n'a plus
// --ignore-ts-errors : une erreur de type fait échouer la construction (donc la promotion), au lieu de partir en production.
// `npx tsc --noEmit` (dossier server) est rejoué par `make preuves` et par la CI.

export function erreurs(dockerfile) {
  const e = []
  const sansCommentaires = dockerfile.replace(/^\s*#.*$/gm, '')
  if (/ignore-ts-errors/.test(sansCommentaires)) e.push('--ignore-ts-errors est de retour dans le Dockerfile')
  if (!/node ace build\b/.test(sansCommentaires)) e.push('la commande de build du serveur (node ace build) est introuvable')
  return e
}

test('le Dockerfile compile le serveur sans ignorer les erreurs de type', () => {
  assert.deepEqual(erreurs(readFileSync(new URL('../Dockerfile', import.meta.url), 'utf8')), [])
})

test('le contrôle refuse le drapeau et un build absent', () => {
  assert.notDeepEqual(erreurs('RUN node ace build --ignore-ts-errors'), [])
  assert.notDeepEqual(erreurs('RUN npm run build'), [])
  assert.deepEqual(erreurs('# --ignore-ts-errors retiré\nRUN node ace build && ls'), [])
})
