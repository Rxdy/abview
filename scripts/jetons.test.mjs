import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// R-08 (docs/risques.md) : les jetons ne finissent jamais dans un journal. Le comportement du contrôle d'accès est prouvé par
// server/tests/functional/ecritures_protegees.spec.ts ; ici on interdit les fuites par les journaux (nginx et serveur).

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const lire = (p) => readFileSync(path.join(racine, p), 'utf8')
const SANS_COMMENTAIRE = (t) => t.replace(/#[^\n]*/g, '')

function fichiersTs(dossier) {
  const sortie = []
  for (const nom of readdirSync(dossier)) {
    const chemin = path.join(dossier, nom)
    if (statSync(chemin).isDirectory()) sortie.push(...fichiersTs(chemin))
    else if (chemin.endsWith('.ts')) sortie.push(chemin)
  }
  return sortie
}

export function erreursNginx(conf) {
  const texte = SANS_COMMENTAIRE(conf)
  const erreurs = []
  if (/\$http_authorization/i.test(texte)) erreurs.push('nginx : l\'en-tête Authorization est utilisé (journal ou transmission modifiée)')
  if (/log_format/.test(texte)) erreurs.push('nginx : log_format personnalisé, à contrôler (le format par défaut ne journalise pas Authorization)')
  return erreurs
}

// Une ligne de code qui journalise (logger.*, console.*) et mentionne un jeton ou un en-tête de requête est une fuite possible
export function erreursServeur(source, nom) {
  const erreurs = []
  source.split('\n').forEach((ligne, i) => {
    if (!/(logger|console|log)\.\w+\(|\blogger\b/.test(ligne)) return
    if (/TOKEN|authorization|\.headers?\(|jeton\b|Bearer/i.test(ligne)) erreurs.push(`${nom}:${i + 1} : journalise un jeton ou un en-tête`)
  })
  return erreurs
}

test('nginx ne journalise ni ne manipule l\'en-tête Authorization', () => {
  assert.deepEqual(erreursNginx(lire('docker/nginx.conf')), [])
})

test('aucun journal du serveur ne contient de jeton ni d\'en-tête de requête', () => {
  const dossier = path.join(racine, 'server/app')
  const erreurs = fichiersTs(dossier).flatMap((f) => erreursServeur(readFileSync(f, 'utf8'), path.relative(racine, f)))
  assert.deepEqual(erreurs, [])
})

test('le serveur ne journalise pas les requêtes entrantes avec leurs en-têtes', () => {
  const conf = lire('server/config/app.ts') + lire('server/config/logger.ts')
  assert.doesNotMatch(conf, /serializers\s*:[^}]*headers/i)
})

test('les contrôles détectent chaque fuite', () => {
  assert.notDeepEqual(erreursNginx('log_format x \'$http_authorization\';'), [])
  assert.notDeepEqual(erreursNginx('proxy_set_header X-A $http_authorization;'), [])
  assert.deepEqual(erreursNginx('# $http_authorization commenté\nserver {}'), [])
  assert.notDeepEqual(erreursServeur('logger.info(`jeton ${process.env.ABVIEW_ADMIN_TOKEN}`)', 'a.ts'), [])
  assert.notDeepEqual(erreursServeur('logger.debug(request.headers())', 'a.ts'), [])
  assert.notDeepEqual(erreursServeur("console.log('Bearer', x)", 'a.ts'), [])
  assert.deepEqual(erreursServeur("logger.info('démarré')", 'a.ts'), [])
})
