import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'

// Risques R-02, R-05 et R-06 (docs/risques.md) : le compose de production garde ses garanties.
// Le compose est résolu par Docker lui-même, sans aucune variable d'environnement (sauf APP_KEY, obligatoire) ni fichier .env :
// une valeur secrète écrite en clair dans le fichier apparaîtrait donc dans la configuration résolue.

const SECRET = /(TOKEN|SECRET|PASSWORD|API_KEY|REFRESH|APP_KEY)/

export function controler(config) {
  const erreurs = []
  const services = config.services ?? {}
  for (const [nom, service] of Object.entries(services)) {
    if (!service.healthcheck) erreurs.push(`${nom} : pas de healthcheck`)
    if (service.restart !== 'unless-stopped') erreurs.push(`${nom} : restart n'est pas unless-stopped`)
    for (const [cle, valeur] of Object.entries(service.environment ?? {})) {
      if (SECRET.test(cle) && cle !== 'APP_KEY' && valeur) erreurs.push(`${nom} : ${cle} a une valeur en clair dans le compose`)
    }
  }
  const backend = services.backend
  if (!backend) return [...erreurs, 'service backend absent']
  const recap = backend.environment?.RECAP_DIR
  if (!recap) erreurs.push('backend : RECAP_DIR absent, les archives du récap seraient perdues à chaque mise à jour')
  else {
    const cible = (backend.volumes ?? []).find((v) => v.type === 'bind' && (recap === v.target || recap.startsWith(`${v.target}/`)))
    if (!cible) erreurs.push(`backend : RECAP_DIR (${recap}) n'est dans aucun volume monté`)
  }
  for (const port of backend.ports ?? []) {
    if (port.host_ip !== '127.0.0.1') erreurs.push(`backend : le port ${port.published} est exposé hors de 127.0.0.1`)
  }
  return erreurs
}

const sain = () => ({
  services: {
    backend: {
      restart: 'unless-stopped',
      healthcheck: {},
      environment: { RECAP_DIR: '/app/donnees/recap', ABVIEW_ADMIN_TOKEN: '' },
      volumes: [{ type: 'bind', target: '/app/donnees' }],
      ports: [{ host_ip: '127.0.0.1', published: '3333' }],
    },
  },
})

test('controler : un compose sain ne produit aucune erreur', () => {
  assert.deepEqual(controler(sain()), [])
})

test('controler : détecte chaque régression', () => {
  const cas = {
    'RECAP_DIR absent': (c) => delete c.services.backend.environment.RECAP_DIR,
    'RECAP_DIR hors volume': (c) => (c.services.backend.environment.RECAP_DIR = '/app/database/recap'),
    'préfixe de volume trompeur': (c) => (c.services.backend.environment.RECAP_DIR = '/app/donnees-autre/recap'),
    'secret en clair': (c) => (c.services.backend.environment.ABVIEW_ADMIN_TOKEN = 'abc'),
    'backend exposé': (c) => (c.services.backend.ports = [{ host_ip: undefined, published: '3333' }]),
    'sans healthcheck': (c) => delete c.services.backend.healthcheck,
    'sans restart': (c) => delete c.services.backend.restart,
  }
  for (const [nom, casse] of Object.entries(cas)) {
    const config = sain()
    casse(config)
    assert.notDeepEqual(controler(config), [], nom)
  }
  assert.deepEqual(controler({ services: {} }), ['service backend absent'])
})

const docker = spawnSync('docker', ['compose', 'version'], { stdio: 'ignore' }).status === 0

test('docker-compose.prod.yml résolu par Docker respecte les garanties', { skip: !docker && 'docker compose indisponible' }, () => {
  const sortie = execFileSync(
    'docker',
    ['compose', '--env-file', '/dev/null', '-f', 'docker-compose.prod.yml', 'config', '--format', 'json'],
    { env: { PATH: process.env.PATH, HOME: process.env.HOME, APP_KEY: 'cle-factice' }, stdio: ['ignore', 'pipe', 'ignore'] },
  )
  assert.deepEqual(controler(JSON.parse(sortie)), [])
})
