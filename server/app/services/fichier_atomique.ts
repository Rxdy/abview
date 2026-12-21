import fs from 'node:fs'

/**
 * Écrit un fichier sans jamais le laisser à moitié écrit : le contenu passe par `<fichier>.tmp`, est forcé sur le disque
 * (fsync), puis renommé par-dessus l'ancien (opération atomique). Si l'écriture échoue ou si le processus s'arrête en route,
 * l'ancien fichier reste intact. Lève l'erreur d'origine et nettoie le fichier temporaire.
 */
export function ecrireAtomique(fichier: string, contenu: string): void {
  const temporaire = `${fichier}.tmp`
  let descripteur: number | undefined
  try {
    descripteur = fs.openSync(temporaire, 'w')
    fs.writeFileSync(descripteur, contenu)
    fs.fsyncSync(descripteur)
    fs.closeSync(descripteur)
    descripteur = undefined
    fs.renameSync(temporaire, fichier)
  } catch (erreur) {
    // Le nettoyage ne doit jamais masquer l'erreur d'origine.
    try {
      if (descripteur !== undefined) fs.closeSync(descripteur)
      fs.rmSync(temporaire, { force: true })
    } catch {
      // ignoré : on relance l'erreur de l'écriture
    }
    throw erreur
  }
}
