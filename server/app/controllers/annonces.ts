import type { HttpContext } from '@adonisjs/core/http'
import { autoriser } from '#services/administration'
import AnnoncesService, { ErreurAnnonce } from '#services/annonces'

const service = new AnnoncesService()

/**
 * Annonces à lire à voix haute sur le haut-parleur du Pi.
 * - Un service externe dépose une annonce (POST /annonces) avec son propre jeton ABVIEW_ANNONCES_TOKEN : il ne peut rien d'autre.
 * - Le lecteur du Pi relève les annonces en attente (GET /annonces) et marque chacune lue (POST /annonces/:id/lue)
 *   avec le jeton d'administration : un producteur compromis ne peut donc pas lire les annonces des autres.
 * Le texte des annonces n'est jamais journalisé.
 */
export default class AnnoncesController {
  /**
   * POST /annonces avec { texte, priorite?: "normale" | "haute", valideSecondes?: 10 à 86400 (600 par défaut), cle? }.
   * 201 avec l'annonce créée ; 200 avec { id, creeLe, expireLe } si la même « cle » est renvoyée (nouvel essai de l'émetteur).
   * Le texte n'est pas rendu dans ce cas : le jeton du producteur ne doit pas servir à relire une annonce par sa clé.
   */
  public async ajouter(ctx: HttpContext) {
    if (!autoriser(ctx, 'ABVIEW_ANNONCES_TOKEN')) return
    try {
      const { annonce, creee } = service.ajouter(
        ctx.request.only(['texte', 'priorite', 'valideSecondes', 'cle'])
      )
      if (!creee) {
        const { id, creeLe, expireLe } = annonce
        return ctx.response.status(200).json({ id, creeLe, expireLe })
      }
      return ctx.response.status(201).json(annonce)
    } catch (erreur) {
      if (erreur instanceof ErreurAnnonce) {
        return ctx.response.status(erreur.statut).json({ error: erreur.message })
      }
      throw erreur
    }
  }

  /** GET /annonces : { annonces: [...] }, les annonces à dire (haute priorité d'abord, puis les plus anciennes). */
  public async enAttente(ctx: HttpContext) {
    if (!autoriser(ctx)) return
    return ctx.response.json({ annonces: service.enAttente() })
  }

  /** POST /annonces/:id/lue : 200 avec l'annonce, même si elle était déjà lue ; 404 si elle est inconnue ou périmée. */
  public async lue(ctx: HttpContext) {
    if (!autoriser(ctx)) return
    const annonce = service.marquerLue(ctx.params.id)
    if (!annonce) return ctx.response.status(404).json({ error: 'Annonce inconnue ou périmée' })
    return ctx.response.json(annonce)
  }

  /** POST /annonces/:id/dite : le lecteur commence à la dire (l'écran affiche alors la modale). 404 si inconnue ou périmée. */
  public async dite(ctx: HttpContext) {
    if (!autoriser(ctx)) return
    const annonce = service.marquerDite(ctx.params.id)
    if (!annonce) return ctx.response.status(404).json({ error: 'Annonce inconnue ou périmée' })
    return ctx.response.json(annonce)
  }

  /** GET /annonces/affichage : lecture libre (l'écran). Seulement les annonces en train d'être dites, sans clé ni historique. */
  public async affichage({ response }: HttpContext) {
    return response.json({ annonces: service.affichage() })
  }
}
