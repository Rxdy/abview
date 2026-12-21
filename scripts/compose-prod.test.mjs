import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'

// Risques R-02, R-05 et R-06 (docs/risques.md) : le compose de production garde ses garanties.
// Le compose est résolu par Docker lui-même, sans aucune variable d'environnement (sauf APP_KEY, obligatoire) ni fichier .env :
// une valeur secrète écrite en clair dans le fichier apparaîtrait donc dans la configuration résolue. APP_KEY reçoit une valeur factice
// connue : toute autre valeur (clé écrite en dur, ou valeur par défaut `:-`) fait échouer le contrôle.

const SECRET = /(TOKEN|SECRET|PASS|KEY|CREDENTIAL|PRIVATE|REFRESH)/
// R-09 : capacités rendues après `cap_drop: ALL`, service par service (le démarrage de nginx et le script d'entrée du backend en ont besoin).
// Le lecteur n'écrit pas en lecture seule : Piper et ALSA écrivent dans leur dossier personnel.
export const CAPACITES_PERMISES = {
  frontend: ['CHOWN', 'SETUID', 'SETGID', 'NET_BIND_SERVICE'],
  backend: ['CHOWN', 'SETUID', 'SETGID', 'DAC_READ_SEARCH'],
  lecteur: [],
}
const LECTURE_SEULE = ['frontend', 'backend']
export const CLE_FACTICE = 'cle-factice'

export function controler(config) {
  const erreurs = []
  const services = config.services ?? {}
  for (const [nom, service] of Object.entries(services)) {
    if (!service.healthcheck) erreurs.push(`${nom} : pas de healthcheck`)
    if (service.restart !== 'unless-stopped') erreurs.push(`${nom} : restart n'est pas unless-stopped`)
    // R-09 : aucun service ne garde ses privilèges par défaut
    if (!(service.security_opt ?? []).some((o) => o === 'no-new-privileges:true' || o === 'no-new-privileges=true')) erreurs.push(`${nom} : no-new-privileges absent`)
    if (!(service.cap_drop ?? []).includes('ALL')) erreurs.push(`${nom} : cap_drop ALL absent`)
    if (service.privileged) erreurs.push(`${nom} : conteneur privilégié`)
    if (service.network_mode === 'host') erreurs.push(`${nom} : réseau de l'hôte (ses ports seraient joignables sur toutes les interfaces)`)
    for (const option of service.security_opt ?? []) {
      if (/unconfined/.test(option)) erreurs.push(`${nom} : confinement désactivé (${option})`)
    }
    const permises = CAPACITES_PERMISES[nom] ?? []
    for (const cap of service.cap_add ?? []) {
      if (!permises.includes(cap)) erreurs.push(`${nom} : capacité ${cap} non prévue`)
    }
    if (LECTURE_SEULE.includes(nom) && !service.read_only) erreurs.push(`${nom} : système de fichiers en écriture`)
    for (const [cle, valeur] of Object.entries(service.environment ?? {})) {
      if (SECRET.test(cle) && valeur && !(cle === 'APP_KEY' && valeur === CLE_FACTICE)) erreurs.push(`${nom} : ${cle} a une valeur en clair dans le compose`)
    }
  }
  for (const requis of LECTURE_SEULE) if (!services[requis]) erreurs.push(`service ${requis} absent`)
  const backend = services.backend
  if (!backend) return erreurs
  const recap = backend.environment?.RECAP_DIR
  if (!recap) erreurs.push('backend : RECAP_DIR absent, les archives du récap seraient perdues à chaque mise à jour')
  else {
    const cible = (backend.volumes ?? []).find((v) => v.type === 'bind' && (recap === v.target || recap.startsWith(`${v.target}/`)))
    if (!cible) erreurs.push(`backend : RECAP_DIR (${recap}) n'est dans aucun volume monté`)
  }
  // R-06 : seul le frontend (nginx, 8082 → 80) est joignable depuis le réseau ; tout autre port reste sur 127.0.0.1
  for (const [nom, service] of Object.entries(services)) {
    for (const port of service.ports ?? []) {
      if (nom === 'frontend') {
        if (String(port.published) !== '8082' || String(port.target) !== '80') erreurs.push(`frontend : port ${port.published}→${port.target} inattendu (seul 8082→80)`)
      } else if (port.host_ip !== '127.0.0.1') erreurs.push(`${nom} : le port ${port.published} est exposé hors de 127.0.0.1`)
    }
  }
  return erreurs
}

const sain = () => ({
  services: {
    frontend: {
      restart: 'unless-stopped',
      healthcheck: {},
      security_opt: ['no-new-privileges:true'],
      cap_drop: ['ALL'],
      cap_add: ['CHOWN', 'SETUID', 'SETGID', 'NET_BIND_SERVICE'],
      read_only: true,
      ports: [{ published: '8082', target: 80 }],
    },
    backend: {
      restart: 'unless-stopped',
      healthcheck: {},
      security_opt: ['no-new-privileges:true'],
      cap_drop: ['ALL'],
      cap_add: ['CHOWN', 'SETUID', 'SETGID', 'DAC_READ_SEARCH'],
      read_only: true,
      environment: { RECAP_DIR: '/app/donnees/recap', ABVIEW_ADMIN_TOKEN: '', APP_KEY: CLE_FACTICE },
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
    'APP_KEY écrite en dur': (c) => (c.services.backend.environment.APP_KEY = 'base64:vraie-cle'),
    'nom de secret élargi': (c) => (c.services.backend.environment.ABFLOW_KEY = 'abc123'),
    'frontend sur un autre port': (c) => (c.services.frontend.ports = [{ published: '8083', target: 80 }]),
    'frontend expose aussi un second port': (c) => c.services.frontend.ports.push({ published: '3333', target: 3333 }),
    'service ajouté et exposé': (c) => (c.services.lecteur = { ...c.services.backend, ports: [{ published: '9000', target: 9000 }] }),
    'backend exposé': (c) => (c.services.backend.ports = [{ host_ip: undefined, published: '3333' }]),
    'sans healthcheck': (c) => delete c.services.backend.healthcheck,
    'sans restart': (c) => delete c.services.backend.restart,
    'sans no-new-privileges': (c) => delete c.services.backend.security_opt,
    'sans cap_drop': (c) => delete c.services.backend.cap_drop,
    'cap_drop sans ALL': (c) => (c.services.backend.cap_drop = ['NET_RAW']),
    'réseau de l\'hôte': (c) => (c.services.backend.network_mode = 'host'),
    'privilégié': (c) => (c.services.backend.privileged = true),
    'écriture permise': (c) => delete c.services.backend.read_only,
    'frontend en écriture': (c) => delete c.services.frontend.read_only,
    'frontend absent (renommé)': (c) => { c.services.web = c.services.frontend; delete c.services.frontend },
    'toutes les capacités rendues': (c) => (c.services.backend.cap_add = ['ALL']),
    'capacité en plus': (c) => c.services.frontend.cap_add.push('SYS_ADMIN'),
    'seccomp désactivé': (c) => c.services.backend.security_opt.push('seccomp=unconfined'),
  }
  for (const [nom, casse] of Object.entries(cas)) {
    const config = sain()
    casse(config)
    assert.notDeepEqual(controler(config), [], nom)
  }
  assert.ok(controler({ services: {} }).includes('service backend absent'))
})

const docker = spawnSync('docker', ['compose', 'version'], { stdio: 'ignore' }).status === 0

test('docker-compose.prod.yml résolu par Docker respecte les garanties', { skip: !docker && !process.env.CI && 'docker compose indisponible' }, () => {
  const sortie = execFileSync(
    'docker',
    ['compose', '--env-file', '/dev/null', '-f', 'docker-compose.prod.yml', 'config', '--format', 'json'],
    { env: { PATH: process.env.PATH, HOME: process.env.HOME, APP_KEY: CLE_FACTICE }, stdio: ['ignore', 'pipe', 'ignore'] },
  )
  assert.deepEqual(controler(JSON.parse(sortie)), [])
})
