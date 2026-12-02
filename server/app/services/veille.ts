import fs from 'node:fs'
import path from 'node:path'

/** L'état du mode veille, tel que l'écran le lit. */
export interface EtatVeille {
  actif: boolean
  /** Heure d'entrée en veille (ISO), null hors veille. */
  depuis: string | null
  /** Heure à laquelle la veille s'arrête d'elle-même si personne ne la renouvelle (ISO), null si elle dure jusqu'à nouvel ordre. */
  expireLe: string | null
}

export const VALIDITE_MIN = 10
export const VALIDITE_MAX = 86_400

const NORMAL: EtatVeille = { actif: false, depuis: null, expireLe: null }

/**
 * Mode veille : l'écran affiche le mur de cadres photo à la place du tableau de bord.
 * L'état est gardé dans le volume des données : un redémarrage du serveur ne réveille pas l'écran en pleine veille.
 * Une veille demandée avec une durée de validité (le capteur de présence) expire seule si elle n'est pas renouvelée :
 * si le capteur ou le Pi qui le lit tombe en panne, l'écran se rallume au lieu de rester éteint.
 */
export default class VeilleService {
  private get fichier() {
    return path.join(process.env.DONNEES_DIR || path.join(process.cwd(), 'donnees'), 'veille.json')
  }

  private lireFichier(): EtatVeille {
    try {
      const brut = JSON.parse(fs.readFileSync(this.fichier, 'utf-8'))
      if (brut.actif !== true) return NORMAL
      return {
        actif: true,
        depuis: typeof brut.depuis === 'string' ? brut.depuis : null,
        expireLe: typeof brut.expireLe === 'string' ? brut.expireLe : null,
      }
    } catch {
      // Fichier absent ou illisible : écran en mode normal
      return NORMAL
    }
  }

  private ecrire(etat: EtatVeille) {
    fs.mkdirSync(path.dirname(this.fichier), { recursive: true })
    const temporaire = `${this.fichier}.tmp`
    fs.writeFileSync(temporaire, JSON.stringify(etat))
    fs.renameSync(temporaire, this.fichier) // jamais de fichier à moitié écrit
  }

  etat(maintenant = Date.now()): EtatVeille {
    const etat = this.lireFichier()
    if (etat.actif && etat.expireLe && Date.parse(etat.expireLe) <= maintenant) return NORMAL
    return etat
  }

  /** Entre en veille (ou la renouvelle : l'heure d'entrée est gardée) ou la quitte. */
  regler(actif: boolean, valideSecondes?: number, maintenant = Date.now()): EtatVeille {
    const courant = this.etat(maintenant)
    if (!actif) {
      this.ecrire(NORMAL)
      return NORMAL
    }
    const suivant: EtatVeille = {
      actif: true,
      depuis: courant.actif ? courant.depuis : new Date(maintenant).toISOString(),
      expireLe: valideSecondes ? new Date(maintenant + valideSecondes * 1000).toISOString() : null,
    }
    this.ecrire(suivant)
    return suivant
  }
}
