import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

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

export function controler(conf) {
  const erreurs = []
  const zones = [...conf.matchAll(/limit_req_zone\s+\$binary_remote_addr\s+zone=(\w+):\d+m\s+rate=(\d+)r\/s/g)].map((m) => ({ nom: m[1], debit: Number(m[2]) }))
  if (!zones.length) erreurs.push('aucune zone limit_req_zone')
  if (!/limit_req_status\s+429\s*;/.test(conf)) erreurs.push('limit_req_status 429 absent')
  for (const { cible, corps } of blocs(conf)) {
    const limite = corps.match(/limit_req\s+zone=(\w+)\s+burst=(\d+)/)
    const api = cible.includes('weather|calendar')
    const photos = cible.startsWith('^~ /photos/')
    if (api || photos) {
      if (!limite) erreurs.push(`${cible.slice(0, 30)} : pas de limit_req`)
      else if (!zones.some((z) => z.nom === limite[1])) erreurs.push(`${cible.slice(0, 30)} : zone ${limite[1]} non déclarée`)
    } else if (limite) erreurs.push(`${cible.slice(0, 30)} : limitation sur autre chose que l'API et les photos`)
  }
  if (!blocs(conf).some((b) => b.cible.includes('weather|calendar'))) erreurs.push('bloc de l\'API introuvable')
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
    'limite sur le bloc du site': sain.replace('location = /index.html {', 'location = /index.html {\n limit_req zone=api burst=5;'),
  }
  for (const [nom, texte] of Object.entries(cas)) {
    assert.notEqual(texte, sain, `${nom} : cas sans effet`)
    assert.notDeepEqual(controler(texte), [], nom)
  }
})
