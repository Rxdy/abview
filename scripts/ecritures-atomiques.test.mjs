import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

// Risque R-01 (docs/risques.md) : toute écriture d'un fichier de données du serveur passe par `ecrireAtomique`.
// Ce contrôle échoue si du code de `server/app` appelle `writeFileSync` ou `renameSync` en direct.
const HELPER = path.join('server', 'app', 'services', 'fichier_atomique.ts')

function fichiersTs(dossier) {
  return fs.readdirSync(dossier, { withFileTypes: true }).flatMap((entree) => {
    const chemin = path.join(dossier, entree.name)
    if (entree.isDirectory()) return fichiersTs(chemin)
    return chemin.endsWith('.ts') ? [chemin] : []
  })
}

export function appelsDirects(fichier, contenu) {
  if (fichier === HELPER) return []
  return contenu
    .split('\n')
    .map((ligne, i) => ({ ligne, numero: i + 1 }))
    .filter(({ ligne }) => /\b(writeFileSync|renameSync)\s*\(/.test(ligne))
    .map(({ numero }) => `${fichier}:${numero}`)
}

test('aucune écriture directe (writeFileSync, renameSync) dans server/app hors du helper', () => {
  const trouves = fichiersTs(path.join('server', 'app')).flatMap((f) => appelsDirects(f, fs.readFileSync(f, 'utf8')))
  assert.deepEqual(trouves, [], `Utiliser ecrireAtomique (#services/fichier_atomique) : ${trouves.join(', ')}`)
})

test('le contrôle détecte une écriture directe', () => {
  assert.deepEqual(appelsDirects('server/app/x.ts', 'a\n  fs.writeFileSync(f, d)\n'), ['server/app/x.ts:2'])
  assert.deepEqual(appelsDirects('server/app/x.ts', 'fs.renameSync(a, b)'), ['server/app/x.ts:1'])
  assert.deepEqual(appelsDirects(HELPER, 'fs.renameSync(a, b)'), [])
  assert.deepEqual(appelsDirects('server/app/x.ts', 'ecrireAtomique(f, d)'), [])
})
