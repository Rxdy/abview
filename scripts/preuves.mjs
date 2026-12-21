#!/usr/bin/env node
// Rejoue les preuves du registre des risques (docs/risques.md) : `make preuves` (toutes) ou `make preuve ID=R-07` (une seule).
// Source de vérité : scripts/preuves.json (état + commandes par risque). Un test sauté n'est JAMAIS compté comme réussi :
// il est rapporté « non rejoué » et fait échouer le rejeu complet (code 2), pour que « tout vert » veuille dire « tout rejoué ».
import { spawnSync } from 'node:child_process'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

export const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const ETATS = ['prouvé', 'partiel', 'non couvert', 'choix assumé']

export const lireProuves = () => JSON.parse(readFileSync(path.join(RACINE, 'scripts/preuves.json'), 'utf8'))

// Nombre de tests sautés d'après la sortie (node --test : « # skipped N » ; japa : « N skipped »)
export function sautes(sortie) {
  const node = sortie.match(/^(?:# |ℹ )skipped (\d+)/m) // TAP (« # skipped N ») ou reporter spec de Node récent (« ℹ skipped N »)
  const japa = sortie.match(/(\d+) skipped/)
  return Number((node ?? japa)?.[1] ?? 0)
}

// Une commande qui n'exécute aucun test ne prouve rien (japa sort avec 0 sur un fichier introuvable)
export const aucunTest = (sortie) => /NO TESTS EXECUTED|^(?:# |ℹ )tests 0\b/m.test(sortie)

// Lit les lignes de docs/risques.md : { id → premier mot(s) de la colonne État }
export function lireTable(texte) {
  const table = {}
  for (const ligne of texte.split('\n')) {
    const cellules = ligne.split('|').map((c) => c.trim())
    const id = cellules[1]
    if (!/^R-\d+$/.test(id ?? '')) continue
    const etat = cellules[4] ?? ''
    table[id] = ETATS.find((e) => etat.startsWith(e)) ?? null
  }
  return table
}

export function rejouer(id, preuves = lireProuves()) {
  const risque = preuves[id]
  const resultats = []
  for (const c of risque.commandes) {
    const debut = Date.now()
    const r = spawnSync(c.cmd[0], c.cmd.slice(1), { cwd: path.join(RACINE, c.cwd), encoding: 'utf8', env: process.env })
    const sortie = `${r.stdout ?? ''}\n${r.stderr ?? ''}`
    const nb = sautes(sortie)
    resultats.push({ id, cmd: c.cmd.join(' '), cwd: c.cwd, ok: r.status === 0 && !aucunTest(sortie), sautes: nb, sortie, ms: Date.now() - debut })
  }
  return resultats
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const preuves = lireProuves()
  const demande = process.argv[2]
  const ids = demande ? [demande] : Object.keys(preuves)
  if (demande && !preuves[demande]) { console.error(`Risque inconnu : ${demande}`); process.exit(1) }
  let echec = false, nonRejoue = false
  console.log('Risque   État           Résultat')
  for (const id of ids) {
    const { etat, commandes } = preuves[id]
    if (!commandes.length) { console.log(`${id.padEnd(8)} ${etat.padEnd(15)} aucune preuve (${etat})`); continue }
    for (const r of rejouer(id, preuves)) {
      const verdict = !r.ok ? 'ÉCHEC' : r.sautes ? `NON REJOUÉ (${r.sautes} sauté(s))` : 'ok'
      console.log(`${id.padEnd(8)} ${etat.padEnd(15)} ${verdict.padEnd(24)} ${r.cwd === '.' ? '' : r.cwd + ': '}${r.cmd} (${(r.ms / 1000).toFixed(1)} s)`)
      if (!r.ok) { echec = true; console.log(r.sortie.split('\n').slice(-15).join('\n')) }
      else if (r.sautes) nonRejoue = true
    }
  }
  if (echec) { console.log('\nUne preuve échoue.'); process.exit(1) }
  if (nonRejoue) { console.log('\nDes tests ont été sautés (Docker absent ?) : preuve NON rejouée.'); process.exit(2) }
  console.log('\nToutes les preuves ont été rejouées.')
}
