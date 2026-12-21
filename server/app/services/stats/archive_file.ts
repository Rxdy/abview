import fs from 'node:fs'
import { ecrireAtomique } from '#services/fichier_atomique'

/**
 * Écrit une archive d'année sans jamais en écraser une valide, et sans jamais en laisser une tronquée :
 * le contenu passe par un fichier temporaire puis est renommé (opération atomique). Une archive existante mais
 * illisible (coupure de courant pendant une écriture ancienne) est remplacée. Rend vrai quand une archive lisible existe.
 */
export function ecrireArchive(fichier: string, contenu: unknown): boolean {
  if (fs.existsSync(fichier)) {
    try {
      JSON.parse(fs.readFileSync(fichier, 'utf8'))
      return true
    } catch {
      console.error(`Archive illisible, remplacée : ${fichier}`)
    }
  }
  ecrireAtomique(fichier, JSON.stringify(contenu, null, 2))
  return true
}
