import path from 'node:path'

/**
 * Dossier des archives du récap annuel : statistiques de tâches et de météo, événements de l'année.
 * En production il doit être dans un volume conservé (`RECAP_DIR`, voir docker-compose.prod.yml) : sinon chaque mise à jour de
 * l'image repart de zéro et le récap du 1er janvier n'a rien à raconter. Par défaut : `app/database/recap` (développement, tests).
 */
export function dossierRecap(): string {
  return process.env.RECAP_DIR || path.join(process.cwd(), 'app', 'database', 'recap')
}
