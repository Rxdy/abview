import type { HttpContext } from '@adonisjs/core/http'
import { timingSafeEqual } from 'node:crypto'

/**
 * Écrire (configurations de l'écran, mode veille…) demande le jeton ABVIEW_ADMIN_TOKEN, en en-tête
 * « Authorization: Bearer … ». Sans jeton réglé sur le serveur, l'écriture est coupée (503) : la lecture, elle, reste libre.
 * Rend true si la requête est autorisée ; sinon la réponse d'erreur est déjà envoyée.
 * « variable » nomme un autre jeton, pour qu'un service qui n'écrit qu'une chose (les annonces) n'ait pas les clés du reste.
 */
export function autoriser(
  { request, response }: HttpContext,
  variable = 'ABVIEW_ADMIN_TOKEN'
): boolean {
  const attendu = process.env[variable]
  if (!attendu) {
    response.status(503).json({ error: `Écriture désactivée : ${variable} non défini` })
    return false
  }
  // Seule la forme « Bearer <jeton> » est acceptée : un jeton nu, sans le préfixe, est refusé
  const entete = request.header('authorization') || ''
  const recu = entete.startsWith('Bearer ') ? entete.slice(7) : ''
  const a = Buffer.from(recu)
  const b = Buffer.from(attendu)
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    response.status(401).json({ error: 'Jeton refusé' })
    return false
  }
  return true
}
