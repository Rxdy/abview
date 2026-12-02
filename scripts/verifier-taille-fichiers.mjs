#!/usr/bin/env node
/**
 * Règle de taille : aucun fichier source (hors tests) au-dessus de 500 lignes.
 * Contrôlé en CI (job « Règles du dépôt ») et à la main : node scripts/verifier-taille-fichiers.mjs
 *
 * Sont comptés : .ts, .vue, .js, .mjs de client/src, server/app, server/start, server/config et server/bin.
 * Ne sont pas comptés : les tests, les .d.ts, et les feuilles de style .css (un style découpé hors d'un composant
 * reste lisible en un bloc ; c'est la logique qu'on veut courte).
 *
 * Les fichiers pas encore découpés sont listés dans scripts/taille-fichiers-exceptions.json, avec la date, le lot
 * qui doit les découper et leur taille maximale : une exception ne peut pas grossir. Une exception devenue
 * inutile (fichier redescendu sous la limite) est signalée : la retirer de la liste.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const LIMITE = 500
const DOSSIERS = ['client/src/', 'server/app/', 'server/start/', 'server/config/', 'server/bin/']

/** Un fichier que la règle regarde : du code (pas un test, pas un .d.ts) dans un dossier de sources. */
export function estSource(chemin) {
  if (!DOSSIERS.some((d) => chemin.startsWith(d))) return false
  if (!/\.(ts|vue|js|mjs)$/.test(chemin) || chemin.endsWith('.d.ts')) return false
  if (/(^|\/)(__tests__|tests)\//.test(chemin)) return false
  return !/\.(spec|test)\.[a-z]+$/.test(chemin)
}

/** Nombre de lignes comme `wc -l` : la dernière ligne compte même sans retour à la ligne final. */
export function compterLignes(contenu) {
  if (contenu === '') return 0
  return contenu.split('\n').length - (contenu.endsWith('\n') ? 1 : 0)
}

/**
 * tailles : { chemin: nombre de lignes } des fichiers sources ; exceptions : le contenu du fichier d'exceptions.
 * Rend { erreurs, avertissements } (des phrases).
 */
export function controler(tailles, exceptions = [], limite = LIMITE) {
  const erreurs = []
  const avertissements = []
  const parFichier = new Map()

  for (const e of exceptions) {
    if (!e.fichier || !Number.isInteger(e.lignes) || !e.depuis || !e.decoupage) {
      erreurs.push(`Exception mal formée (il faut fichier, lignes, depuis, decoupage) : ${JSON.stringify(e)}`)
      continue
    }
    if (e.lignes <= limite) erreurs.push(`${e.fichier} : une exception à ${e.lignes} lignes n'a pas de sens (limite ${limite}).`)
    parFichier.set(e.fichier, e)
  }

  for (const [chemin, lignes] of Object.entries(tailles)) {
    const exception = parFichier.get(chemin)
    if (lignes <= limite) {
      if (exception) avertissements.push(`${chemin} : ${lignes} lignes, sous la limite. Retirer son exception (${exception.decoupage}).`)
    } else if (!exception) {
      erreurs.push(`${chemin} : ${lignes} lignes, la limite est ${limite}. Découper le fichier, ou (en dernier recours) le lister dans scripts/taille-fichiers-exceptions.json.`)
    } else if (lignes > exception.lignes) {
      erreurs.push(`${chemin} : ${lignes} lignes, il a grossi depuis son exception (${exception.lignes} au ${exception.depuis}). Une exception ne peut pas grossir.`)
    }
  }

  for (const e of parFichier.values()) {
    if (!(e.fichier in tailles)) avertissements.push(`${e.fichier} : n'existe plus (ou n'est plus un fichier source). Retirer son exception.`)
  }
  return { erreurs, avertissements }
}

function principal() {
  const racine = fileURLToPath(new URL('..', import.meta.url))
  const suivis = execFileSync('git', ['ls-files', '-z'], { cwd: racine, encoding: 'utf8' }).split('\0').filter(Boolean)
  const tailles = {}
  for (const chemin of suivis.filter(estSource)) {
    try {
      tailles[chemin] = compterLignes(readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf8'))
    } catch {
      /* supprimé dans l'arbre de travail mais pas encore dans l'index : ignoré */
    }
  }
  const { exceptions } = JSON.parse(readFileSync(new URL('./taille-fichiers-exceptions.json', import.meta.url), 'utf8'))
  const { erreurs, avertissements } = controler(tailles, exceptions)

  for (const a of avertissements) console.warn(`Avertissement : ${a}`)
  for (const e of erreurs) console.error(`Erreur : ${e}`)
  const nombre = Object.keys(tailles).length
  if (erreurs.length) {
    console.error(`\nRègle des ${LIMITE} lignes : ${erreurs.length} problème(s) sur ${nombre} fichiers.`)
    process.exit(1)
  }
  console.log(`Règle des ${LIMITE} lignes respectée (${nombre} fichiers sources, ${exceptions.length} exception(s) datée(s)).`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) principal()
