import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { lireProuves, lireTable, sautes, RACINE, ETATS } from './preuves.mjs'

// Le registre ne peut pas mentir : l'état écrit dans docs/risques.md est celui de scripts/preuves.json, tout risque « prouvé » a au moins
// une commande de rejeu dont le fichier existe, et chaque fichier de preuve contient un cas négatif (le contrôle refuse la régression).
// Ce test ne rejoue pas les commandes (elles tournent déjà en CI) : `make preuves` le fait.

const preuves = lireProuves()
const table = lireTable(readFileSync(path.join(RACINE, 'docs/risques.md'), 'utf8'))
const NEGATIF = /détecte|refuse|rejette|401|503|429|échoue|échec|intact|interdit|jamais/i

test('chaque risque du registre a une entrée de preuves, et inversement', () => {
  assert.deepEqual(Object.keys(table).sort(), Object.keys(preuves).sort())
})

test('l\'état du registre est celui de preuves.json', () => {
  for (const [id, { etat }] of Object.entries(preuves)) {
    assert.ok(ETATS.includes(etat), `${id} : état inconnu ${etat}`)
    assert.equal(table[id], etat, `${id} : le registre dit « ${table[id]} », preuves.json dit « ${etat} »`)
  }
})

test('« prouvé » veut dire au moins une commande, dont les fichiers existent et refusent une régression', () => {
  for (const [id, { etat, commandes }] of Object.entries(preuves)) {
    if (etat === 'prouvé') assert.ok(commandes.length > 0, `${id} : prouvé sans commande`)
    for (const c of commandes) {
      const fichier = path.join(RACINE, c.fichier)
      assert.ok(existsSync(fichier), `${id} : ${c.fichier} introuvable`)
      if (c.fichier.endsWith('.json')) continue
      assert.match(readFileSync(fichier, 'utf8'), NEGATIF, `${id} : ${c.fichier} n'a aucun cas négatif`)
    }
  }
})

test('un test sauté est reconnu', () => {
  assert.equal(sautes('# tests 3\n# skipped 1\n'), 1)
  assert.equal(sautes('Tests  4 passed, 1 skipped (5)'), 1)
  assert.equal(sautes('# skipped 0\n'), 0)
  assert.equal(sautes('rien'), 0)
})
