import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

// Risque R-04 (docs/risques.md) : une action GitHub non épinglée par SHA peut changer sous nos pieds (chaîne de livraison).
const DOSSIER = path.join('.github', 'workflows')
const SHA = /^[0-9a-f]{40}$/

export function nonEpinglees(contenu, fichier = 'x.yml') {
  return contenu
    .split('\n')
    .map((ligne, i) => ({ m: ligne.match(/^\s*(?:-\s+)?uses:\s*(\S+)/), numero: i + 1 }))
    .filter(({ m }) => m && !m[1].startsWith('./'))
    .filter(({ m }) => !SHA.test(m[1].split('@')[1] ?? ''))
    .map(({ m, numero }) => `${fichier}:${numero} ${m[1]}`)
}

test('toutes les actions des workflows sont épinglées par SHA', () => {
  const trouves = fs
    .readdirSync(DOSSIER)
    .filter((f) => f.endsWith('.yml'))
    .flatMap((f) => nonEpinglees(fs.readFileSync(path.join(DOSSIER, f), 'utf8'), f))
  assert.deepEqual(trouves, [])
})

test('le contrôle détecte une action non épinglée et accepte les appels locaux', () => {
  assert.equal(nonEpinglees('  - uses: actions/checkout@v4').length, 1)
  assert.equal(nonEpinglees('  - uses: actions/checkout@main').length, 1)
  assert.equal(nonEpinglees('  - uses: actions/checkout').length, 1)
  assert.deepEqual(nonEpinglees('  - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7'), [])
  assert.deepEqual(nonEpinglees('    uses: ./.github/workflows/ci.yml'), [])
})
