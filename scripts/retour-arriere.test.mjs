import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

// R-05 (docs/risques.md) : le workflow de retour arrière ne reconstruit rien, ne s'exécute pas en même temps qu'une promotion, ne laisse pas
// la version entrer dans un script sans validation, et ne change les tags qu'hors essai. Le comportement réel ne se prouve qu'en l'exécutant
// (Actions → Retour arrière, « essai » d'abord) : voir docs/retour-arriere.md.

const lire = (f) => readFileSync(new URL(`../.github/workflows/${f}`, import.meta.url), 'utf8')
const sansCommentaires = (t) => t.replace(/^\s*#.*$/gm, '')

export function erreurs(wf, promotion) {
  const e = []
  const t = sansCommentaires(wf)
  if (!/^on:\s*\n\s+workflow_dispatch:/m.test(t) || /^\s+(push|pull_request|schedule):/m.test(t)) e.push('doit se lancer à la main seulement (workflow_dispatch)')
  const groupe = (x) => sansCommentaires(x).match(/concurrency:\s*\n\s+group:\s*(.+)/)?.[1]
  if (!groupe(wf) || groupe(wf) !== groupe(promotion).replace('${{ github.ref }}', 'refs/heads/main')) e.push('groupe de concurrence différent de promotion.yml')
  if (/cancel-in-progress:\s*true/.test(t)) e.push('annule une promotion en cours')
  if (/\$\{\{[^}]*inputs\.version/.test(t.replace(/^\s*VERSION:.*$/m, ''))) e.push('inputs.version utilisé hors de la variable VERSION (injection de commande)')
  if (!/\^v\[0-9\]\+\\\.\[0-9\]\+\\\.\[0-9\]\+\$/.test(t)) e.push('pas de validation vX.Y.Z de la version')
  if (/docker\s+(buildx\s+)?build\b|docker\/build-push-action|setup-buildx/.test(t)) e.push('reconstruit une image')
  if (!/images\.sh etiqueter "\$RUNNER_TEMP\/retour\/manifeste\.json" prod latest/.test(t)) e.push('ne repose pas prod et latest depuis retour/manifeste.json (le nom manifeste.json doit être gardé)')
  // Toute commande qui change des tags ou publie doit être dans une étape réservée au mode hors essai
  for (const etape of t.split(/\n\s+- (?=name:|uses:|run:)/)) {
    const ecrit = /images\.sh etiqueter|oras (tag|push)|imagetools create|docker (push|tag)/.test(etape)
    if (ecrit && !/if:\s*\$\{\{\s*inputs\.essai != true\s*\}\}/.test(etape)) e.push(`étape qui change des tags hors condition « hors essai » : ${etape.slice(0, 50).trim()}`)
  }
  if (/retour\.json/.test(t)) e.push('manifeste renommé retour.json : images.sh ne retrouverait pas l\'artefact publié')
  if (!/essai:[\s\S]*?default:\s*true/.test(t)) e.push('« essai » n\'est pas vrai par défaut')
  if (!/docker buildx imagetools inspect/.test(t)) e.push('n\'vérifie pas que les images existent')
  if (/permissions:[\s\S]*contents:\s*write/.test(t)) e.push('droit contents: write inutile')
  return e
}

test('le workflow de retour arrière respecte ses garanties', () => {
  assert.deepEqual(erreurs(lire('retour-arriere.yml'), lire('promotion.yml')), [])
})

test('le contrôle détecte chaque régression', () => {
  const wf = lire('retour-arriere.yml')
  const promo = lire('promotion.yml')
  const cas = {
    'déclenché par un push': wf.replace('on:\n  workflow_dispatch:', 'on:\n  push:\n    branches: [main]\n  workflow_dispatch:'),
    'autre groupe de concurrence': wf.replace('group: promotion-refs/heads/main', 'group: retour'),
    'annulation en cours': wf.replace('cancel-in-progress: false', 'cancel-in-progress: true'),
    'version interpolée dans un script': wf.replace('echo "Essai : rien', 'echo "${{ inputs.version }}" "Essai : rien'),
    'validation retirée': wf.replace('^v[0-9]+\\.[0-9]+\\.[0-9]+$', '.*'),
    'reconstruction': wf.replace('docker buildx imagetools inspect "$ref"', 'docker build "$ref"'),
    'version par github.event.inputs': wf.replace('echo "Essai : rien', 'echo "${{ github.event.inputs.version }}" "Essai : rien'),
    'manifeste renommé': wf.replaceAll('retour/manifeste.json', 'retour.json'),
    'deuxième étape qui pose des tags': wf.replace('      - name: Essai', '      - name: Autre\n        run: oras tag x prod\n\n      - name: Essai'),
    'tags posés même en essai': wf.replace('if: ${{ inputs.essai != true }}\n        run: .github', 'run: .github'),
    'essai faux par défaut': wf.replace('default: true', 'default: false'),
    'sans contrôle des images': wf.replaceAll('docker buildx imagetools inspect', 'true'),
    'droit en écriture': wf.replace('permissions:\n  contents: read\n\njobs', 'permissions:\n  contents: write\n\njobs'),
  }
  for (const [nom, texte] of Object.entries(cas)) {
    assert.notEqual(texte, wf, `${nom} : cas sans effet`)
    assert.notDeepEqual(erreurs(texte, promo), [], nom)
  }
})

// GitHub refuse tout le fichier (« workflow file issue », le workflow n'apparaît même pas) pour une erreur de syntaxe YAML. Cas déjà arrivé :
// `run: echo "Essai : rien"` (« : » dans une valeur sans guillemets ni bloc). On l'interdit dans tous les workflows.
export function erreursYaml(texte, nom) {
  const e = []
  texte.split('\n').forEach((ligne, i) => {
    const m = ligne.match(/^\s*(?:- )?(run|if|name|description|group):\s+(?![|>"'\[{&*!%@`])(.+)$/)
    if (!m) return
    if (/:(\s|$)/.test(m[2]) || /\s#/.test(m[2].replace(/\$\{\{.*?\}\}/g, ''))) {
      e.push(`${nom}:${i + 1} : valeur ${m[1]} sur une ligne avec « : » ou « # » sans guillemets (YAML invalide)`)
    }
  })
  return e
}

test('aucun workflow n\'a de valeur YAML invalide sur une ligne', () => {
  const dossier = new URL('../.github/workflows/', import.meta.url)
  const toutes = readdirSync(dossier).filter((f) => f.endsWith('.yml')).flatMap((f) => erreursYaml(readFileSync(new URL(f, dossier), 'utf8'), f))
  assert.deepEqual(toutes, [])
})

test('le contrôle YAML refuse « : » dans une valeur sans guillemets', () => {
  assert.notDeepEqual(erreursYaml('        run: echo "Essai : rien"', 'x.yml'), [])
  assert.notDeepEqual(erreursYaml('  - name: Étape : suite', 'x.yml'), [])
  assert.deepEqual(erreursYaml('        run: |\n          echo "Essai : rien"', 'x.yml'), [])
  assert.deepEqual(erreursYaml('        run: echo "ok"', 'x.yml'), [])
  assert.deepEqual(erreursYaml("        name: 'Étape : suite'", 'x.yml'), [])
})
