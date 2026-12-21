import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

// Risque R-07 (docs/risques.md) : l'API et les photos passent par une limitation de débit nginx, les fichiers de l'écran non.
// Le contrôle lit docker/nginx.conf ; le comportement réel (429 au-delà de la rafale, reprise après une pause) a été mesuré sur l'image.

export function blocs(conf) {
  const resultat = []
  const re = /location\s+([^{]+?)\s*\{/g
  let m
  while ((m = re.exec(conf))) {
    let profondeur = 1
    let i = re.lastIndex
    while (profondeur > 0 && i < conf.length) {
      if (conf[i] === '{') profondeur++
      else if (conf[i] === '}') profondeur--
      i++
    }
    resultat.push({ cible: m[1].trim(), corps: conf.slice(re.lastIndex, i - 1) })
  }
  return resultat
}

// Promesses du registre (docs/risques.md, R-07) : API 10 r/s rafale 40 nodelay ; photos 30 r/s rafale 100 nodelay, chacune dans sa zone.
const ATTENDU = { api: { debit: 10, rafale: 40 }, photos: { debit: 30, rafale: 100 } }

export function controler(brut) {
  const erreurs = []
  const conf = brut.replace(/#[^\n]*/g, '') // une directive commentée ne compte pas
  const zones = new Map([...conf.matchAll(/limit_req_zone\s+\$binary_remote_addr\s+zone=(\w+):\d+m\s+rate=(\d+)r\/s\s*;/g)].map((m) => [m[1], Number(m[2])]))
  for (const [nom, { debit }] of Object.entries(ATTENDU)) {
    if (zones.get(nom) !== debit) erreurs.push(`zone ${nom} : ${debit} r/s attendus, trouvé ${zones.get(nom) ?? 'rien'}`)
  }
  if (!/limit_req_status\s+429\s*;/.test(conf)) erreurs.push('limit_req_status 429 absent')

  const liste = blocs(conf)
  // Hors des location (niveau http ou server), toute limite serait héritée par les fichiers de l'écran
  let horsLocation = conf
  for (const { cible, corps } of liste) horsLocation = horsLocation.replace(corps, '')
  if (/limit_req\s/.test(horsLocation)) erreurs.push('limit_req hors d\'un bloc location : hérité par les fichiers de l\'écran')

  const api = liste.find((b) => b.cible.includes('weather|calendar'))
  const photos = liste.find((b) => b.cible.startsWith('^~ /photos/'))
  if (!api) erreurs.push('bloc de l\'API introuvable')
  if (!photos) erreurs.push('bloc ^~ /photos/ introuvable')
  for (const [nom, bloc] of [['api', api], ['photos', photos]]) {
    if (!bloc) continue
    const limite = bloc.corps.match(/limit_req\s+zone=(\w+)\s+burst=(\d+)(\s+nodelay)?\s*;/)
    if (!limite) erreurs.push(`${nom} : pas de limit_req`)
    else if (limite[1] !== nom || Number(limite[2]) !== ATTENDU[nom].rafale || !limite[3]) {
      erreurs.push(`${nom} : attendu zone=${nom} burst=${ATTENDU[nom].rafale} nodelay, trouvé ${limite[0]}`)
    }
  }
  for (const { cible, corps } of liste) {
    if (cible !== api?.cible && cible !== photos?.cible && /limit_req\s/.test(corps)) erreurs.push(`${cible.slice(0, 30)} : limitation sur autre chose que l'API et les photos`)
  }
  return erreurs
}

const conf = () => readFileSync(new URL('../docker/nginx.conf', import.meta.url), 'utf8')

test('nginx.conf : l\'API et les photos sont limitées, pas les fichiers de l\'écran', () => {
  assert.deepEqual(controler(conf()), [])
})

test('controler : détecte chaque régression', () => {
  const sain = conf()
  const cas = {
    'zone retirée': sain.replace(/limit_req_zone[^\n]*\n/g, ''),
    'statut 429 retiré': sain.replace('limit_req_status 429;', ''),
    'API sans limite': sain.replace('limit_req zone=api burst=40 nodelay;', ''),
    'photos sans limite': sain.replace(/limit_req zone=photos[^\n]*\n/, ''),
    'zone inconnue': sain.replace('limit_req zone=api', 'limit_req zone=autre'),
    'limite sur un autre bloc': sain.replace('location = /index.html {', 'location = /index.html {\n limit_req zone=api burst=5;'),
    'limite héritée du serveur': sain.replace('server_tokens off;', 'server_tokens off;\n        limit_req zone=api burst=5;'),
    'limite héritée de http': sain.replace('limit_req_status 429;', 'limit_req_status 429;\n    limit_req zone=api burst=5;'),
    'directives commentées': sain.replace(/^(\s*)(limit_req\s)/gm, '$1# $2'),
    'débit trop bas': sain.replace('rate=10r/s', 'rate=1r/s'),
    'rafale trop basse': sain.replace('burst=40', 'burst=1'),
    'sans nodelay': sain.replace('burst=40 nodelay', 'burst=40'),
    'photos sur la zone api': sain.replace('limit_req zone=photos', 'limit_req zone=api'),
    'bloc photos supprimé': sain.replace(/location \^~ \/photos\/ \{[\s\S]*?\n        \}\n/, ''),
  }
  for (const [nom, texte] of Object.entries(cas)) {
    assert.notEqual(texte, sain, `${nom} : cas sans effet`)
    assert.notDeepEqual(controler(texte), [], nom)
  }
})

// nginx lui-même doit accepter le fichier : une faute de frappe ferait redémarrer le frontend en boucle. L'image est celle du Dockerfile ;
// le nom `backend` est rendu résolvable pour que la vérification de l'upstream passe.
const docker = spawnSync('docker', ['version'], { stdio: 'ignore' }).status === 0
test('nginx -t accepte docker/nginx.conf', { skip: !docker && !process.env.CI && 'docker indisponible' }, () => {
  const dockerfile = readFileSync(new URL('../Dockerfile', import.meta.url), 'utf8')
  const image = dockerfile.match(/^FROM (nginx:\S+)/m)?.[1]
  assert.ok(image, 'image nginx introuvable dans le Dockerfile')
  const fichier = fileURLToPath(new URL('../docker/nginx.conf', import.meta.url))
  const r = spawnSync('docker', ['run', '--rm', '--add-host', 'backend:127.0.0.1', '-v', `${fichier}:/etc/nginx/nginx.conf:ro`, image, 'nginx', '-t'], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
})
