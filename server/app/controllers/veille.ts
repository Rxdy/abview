import type { HttpContext } from '@adonisjs/core/http'
import { autoriser } from '#services/administration'
import VeilleService, { VALIDITE_MAX, VALIDITE_MIN } from '#services/veille'

const service = new VeilleService()

/**
 * Mode veille : quand il est actif, l'écran affiche le mur de cadres photo à la place du tableau de bord.
 * L'écran demande l'état toutes les quelques secondes. On l'active par une commande (make veille-on) ou par le
 * capteur de présence (scripts/capteur-presence), qui appellent la même route.
 */
export default class VeilleController {
  /** GET /veille : { actif, depuis, expireLe } (lecture libre, comme la configuration de l'écran). */
  public async etat({ response }: HttpContext) {
    return response.json(service.etat())
  }

  /**
   * PUT /veille avec { "actif": true | false } et le jeton d'administration.
   * « valideSecondes » (10 à 86400, avec actif: true) : la veille s'arrête d'elle-même passé ce délai si elle n'est pas
   * renouvelée. Sans lui, elle dure jusqu'à nouvel ordre.
   */
  public async regler(ctx: HttpContext) {
    if (!autoriser(ctx)) return
    const demande = ctx.request.input('actif')
    if (typeof demande !== 'boolean') {
      return ctx.response.status(400).json({ error: 'actif : true ou false attendu' })
    }
    const validite = ctx.request.input('valideSecondes')
    if (
      validite !== undefined &&
      (!Number.isInteger(validite) || validite < VALIDITE_MIN || validite > VALIDITE_MAX)
    ) {
      return ctx.response
        .status(400)
        .json({ error: `valideSecondes : entier de ${VALIDITE_MIN} à ${VALIDITE_MAX} attendu` })
    }
    return ctx.response.json(service.regler(demande, validite))
  }
}
