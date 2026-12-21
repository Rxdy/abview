import { test } from '@japa/runner'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { ecrireAtomique } from '#services/fichier_atomique'

function dossierTemporaire() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'atomique-'))
}

test.group('ecrireAtomique : jamais de fichier tronqué', () => {
  test('écrit le contenu et ne laisse pas de fichier temporaire', ({ assert }) => {
    const dossier = dossierTemporaire()
    const fichier = path.join(dossier, 'donnees.json')
    ecrireAtomique(fichier, '{"a":1}')
    assert.equal(fs.readFileSync(fichier, 'utf8'), '{"a":1}')
    assert.deepEqual(fs.readdirSync(dossier), ['donnees.json'])
  })

  test('remplace une version précédente', ({ assert }) => {
    const dossier = dossierTemporaire()
    const fichier = path.join(dossier, 'donnees.json')
    ecrireAtomique(fichier, '{"v":1}')
    ecrireAtomique(fichier, '{"v":2}')
    assert.equal(fs.readFileSync(fichier, 'utf8'), '{"v":2}')
  })

  test("l'ancien fichier reste intact quand l'écriture échoue", ({ assert }) => {
    const dossier = dossierTemporaire()
    const fichier = path.join(dossier, 'donnees.json')
    ecrireAtomique(fichier, '{"v":"ancien"}')
    // Un dossier à la place du fichier temporaire fait échouer l'écriture (EISDIR).
    fs.mkdirSync(`${fichier}.tmp`)
    assert.throws(() => ecrireAtomique(fichier, '{"v":"nouveau"}'), /EISDIR/)
    assert.equal(fs.readFileSync(fichier, 'utf8'), '{"v":"ancien"}')
  })

  test("l'ancien fichier reste intact quand le renommage échoue, et le temporaire est nettoyé", ({
    assert,
  }) => {
    const dossier = dossierTemporaire()
    const cible = path.join(dossier, 'cible')
    fs.mkdirSync(cible) // renommer un fichier par-dessus un dossier échoue
    fs.writeFileSync(path.join(cible, 'garde'), 'x')
    assert.throws(() => ecrireAtomique(cible, '{"v":1}'))
    assert.isFalse(fs.existsSync(`${cible}.tmp`))
    assert.isTrue(fs.existsSync(path.join(cible, 'garde')))
  })

  test("l'ancien fichier reste intact quand l'écriture échoue après l'ouverture du temporaire", ({
    assert,
  }) => {
    const dossier = dossierTemporaire()
    const fichier = path.join(dossier, 'donnees.json')
    ecrireAtomique(fichier, '{"v":"ancien"}')
    // Un contenu invalide fait échouer l'écriture alors que le fichier temporaire est déjà ouvert.
    assert.throws(() => ecrireAtomique(fichier, undefined as unknown as string))
    assert.equal(fs.readFileSync(fichier, 'utf8'), '{"v":"ancien"}')
    assert.deepEqual(fs.readdirSync(dossier), ['donnees.json'])
  })
})
