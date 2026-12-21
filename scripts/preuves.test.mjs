import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { lireProuves, lireTable, sautes, aucunTest, RACINE, ETATS } from './preuves.mjs'

// Le registre ne peut pas mentir : l'état écrit dans docs/risques.md est celui de scripts/preuves.json, tout risque « prouvé » a au moins
// une commande de rejeu dont le fichier existe, et chaque fichier de preuve contient un cas négatif (le contrôle refuse la régression).
// Ce test ne rejoue pas les commandes (elles tournent déjà en CI) : `make preuves` le fait.

const preuves = lireProuves()
const table = lireTable(readFileSync(path.join(RACINE, 'docs/risques.md'), 'utf8'))
// Marqueurs explicites d'un cas négatif, cherchés dans le code SANS les commentaires : une assertion qui exige un refus, une différence ou une erreur
const NEGATIF = /not(Deep)?Equal|notInclude|doesNotMatch|\.throws|rejects|isFalse|assertStatus\((4|5)\d\d\)|\b(401|429|503)\b|assert\.ok\(!|erreurs\.push|test\(\s*['"`][^'"`]*(détecte|refuse)/
const sansCommentaires = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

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
      assert.ok(c.cmd.join(' ').includes(path.relative(c.cwd === '.' ? '.' : c.cwd, c.fichier)), `${id} : la commande ne lance pas ${c.fichier}`)
      assert.match(sansCommentaires(readFileSync(fichier, 'utf8')), NEGATIF, `${id} : ${c.fichier} n'a aucun cas négatif`)
    }
  }
})

test('un test sauté ou absent est reconnu, sur la vraie sortie de ce Node', () => {
  const dossier = mkdtempSync(path.join(tmpdir(), 'preuves-'))
  const f = path.join(dossier, 'x.test.mjs')
  writeFileSync(f, "import {test} from 'node:test'\ntest('a', {skip: true}, () => {})\ntest('b', () => {})\n")
  const r = spawnSync(process.execPath, ['--test', f], { encoding: 'utf8', env: { ...process.env, NODE_TEST_CONTEXT: undefined } })
  assert.equal(sautes(`${r.stdout}\n${r.stderr}`), 1)
  assert.ok(aucunTest('NO TESTS EXECUTED'))
  assert.ok(aucunTest('ℹ tests 0\n'))
  assert.ok(!aucunTest('ℹ tests 3\n'))
})

test('un test sauté est reconnu', () => {
  assert.equal(sautes('# tests 3\n# skipped 1\n'), 1)
  assert.equal(sautes('Tests  4 passed, 1 skipped (5)'), 1)
  assert.equal(sautes('ℹ skipped 2\n'), 2)
  assert.equal(sautes('# skipped 0\n'), 0)
  assert.equal(sautes('rien'), 0)
})
