import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LIMITE, compterLignes, controler, estSource } from './verifier-taille-fichiers.mjs'

const exception = (fichier, lignes) => ({ fichier, lignes, depuis: '2026-12-01', decoupage: 'lot X' })

test('estSource : du code des dossiers de sources, sans les tests ni les .d.ts ni le CSS', () => {
  for (const ok of ['client/src/views/EditeurView.vue', 'client/src/stores/tasksStore.ts', 'server/app/services/stats.ts', 'server/start/routes.ts', 'server/bin/server.ts']) {
    assert.equal(estSource(ok), true, ok)
  }
  for (const non of [
    'client/src/views/__tests__/EditeurView.spec.ts',
    'client/src/foo.test.ts',
    'server/tests/functional/stats.spec.ts',
    'client/src/env.d.ts',
    'client/src/components/WeatherModule.css',
    'server/app/database/data/horaires.json',
    'docs/bpmn/processus.mjs',
    'scripts/verifier-taille-fichiers.mjs',
  ]) {
    assert.equal(estSource(non), false, non)
  }
})

test('compterLignes : comme wc -l, avec ou sans retour à la ligne final', () => {
  assert.equal(compterLignes(''), 0)
  assert.equal(compterLignes('a\nb\n'), 2)
  assert.equal(compterLignes('a\nb'), 2)
  assert.equal(compterLignes('\n'), 1)
})

test('un fichier à la limite exacte passe, un de plus échoue', () => {
  assert.deepEqual(controler({ 'client/src/a.ts': LIMITE }), { erreurs: [], avertissements: [] })
  const { erreurs } = controler({ 'client/src/a.ts': LIMITE + 1 })
  assert.equal(erreurs.length, 1)
  assert.match(erreurs[0], /client\/src\/a\.ts : 501 lignes/)
})

test('un fichier listé en exception passe tant qu’il ne grossit pas', () => {
  const ex = [exception('client/src/a.ts', 700)]
  assert.deepEqual(controler({ 'client/src/a.ts': 700 }, ex).erreurs, [])
  assert.deepEqual(controler({ 'client/src/a.ts': 650 }, ex).erreurs, [])
  const { erreurs } = controler({ 'client/src/a.ts': 701 }, ex)
  assert.match(erreurs[0], /grossi/)
})

test('une exception devenue inutile ou orpheline est signalée sans faire échouer', () => {
  const ex = [exception('client/src/a.ts', 700), exception('client/src/disparu.ts', 600)]
  const { erreurs, avertissements } = controler({ 'client/src/a.ts': 300 }, ex)
  assert.deepEqual(erreurs, [])
  assert.equal(avertissements.length, 2)
  assert.match(avertissements[0], /Retirer son exception/)
  assert.match(avertissements[1], /n'existe plus/)
})

test('une exception mal formée ou sans objet est refusée', () => {
  assert.match(controler({}, [{ fichier: 'client/src/a.ts', lignes: 700 }]).erreurs[0], /mal formée/)
  assert.match(controler({}, [exception('client/src/a.ts', 400)]).erreurs[0], /n'a pas de sens/)
})

test('le fichier d’exceptions réel est bien formé', async () => {
  const { readFileSync } = await import('node:fs')
  const { exceptions } = JSON.parse(readFileSync(new URL('./taille-fichiers-exceptions.json', import.meta.url), 'utf8'))
  assert.deepEqual(controler({}, exceptions).erreurs, [])
})
