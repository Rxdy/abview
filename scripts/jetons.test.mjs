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

// Appels de journalisation (logger.*, console.*) lus en entier, de la parenthèse ouvrante à la fermante, sur plusieurs lignes
export function appelsJournal(source) {
  const appels = []
  const re = /\b(?:logger|console)\.\w+\s*\(/g
  let m
  while ((m = re.exec(source))) {
    let profondeur = 1
    let i = re.lastIndex
    while (profondeur > 0 && i < source.length) {
      if (source[i] === '(') profondeur++
      else if (source[i] === ')') profondeur--
      i++
    }
    appels.push({ ligne: source.slice(0, m.index).split('\n').length, texte: source.slice(m.index, i) })
  }
  return appels
}

// Seuls ces fichiers lisent les en-têtes de la requête : le contrôle d'accès, et le middleware qui impose Accept: application/json
const LIT_LES_ENTETES = ['server/app/services/administration.ts', 'server/app/middleware/force_json_response_middleware.ts']

export function erreursServeur(source, nom) {
  const erreurs = []
  for (const { ligne, texte } of appelsJournal(source)) {
    if (/TOKEN|authorization|request\.headers?\b|jeton\b|Bearer/i.test(texte)) erreurs.push(`${nom}:${ligne} : journalise un jeton ou un en-tête`)
  }
  // Un en-tête lu dans une variable puis journalisé échapperait au contrôle précédent : seuls deux fichiers y ont droit
  if (!LIT_LES_ENTETES.includes(nom) && /request\.headers?\b/.test(source.replace(/\/\/.*$/gm, ''))) {
    erreurs.push(`${nom} : lit les en-têtes de la requête (réservé à ${LIT_LES_ENTETES.join(', ')})`)
  }
  return erreurs
}

test('nginx ne journalise ni ne manipule l\'en-tête Authorization', () => {
  assert.deepEqual(erreursNginx(lire('docker/nginx.conf')), [])
})

test('aucun journal du serveur ne contient de jeton ni d\'en-tête de requête', () => {
  const fichiers = [...fichiersTs(path.join(racine, 'server/app')), ...fichiersTs(path.join(racine, 'server/start'))]
  const erreurs = fichiers.flatMap((f) => erreursServeur(readFileSync(f, 'utf8'), path.relative(racine, f)))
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
  assert.notDeepEqual(erreursServeur('logger.warn(\n  { e: request.header("authorization") },\n  "refus"\n)', 'a.ts'), [])
  assert.notDeepEqual(erreursServeur('const h = request.headers()\nlogger.info(h)', 'a.ts'), [])
  assert.deepEqual(erreursServeur("logger.info('démarré')", 'a.ts'), [])
  assert.deepEqual(erreursServeur('const h = request.headers()', LIT_LES_ENTETES[1]), [])
})
