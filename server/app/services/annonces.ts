import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

export type Priorite = 'normale' | 'haute'

export interface Annonce {
  id: string
  texte: string
  priorite: Priorite
  creeLe: string
  /** Passé cette heure (ISO), l'annonce n'est plus lue ni gardée. */
  expireLe: string
  /** Heure à laquelle le Pi l'a annoncée (ISO), null tant qu'elle attend. */
  lueLe: string | null
  /** Heure à laquelle le Pi a commencé à la dire (ISO), null tant qu'elle n'est pas prise. L'écran affiche la modale à ce moment-là. */
  diteLe: string | null
  /** Clé facultative de l'émetteur : un second envoi avec la même clé ne crée pas de doublon. */
  cle: string | null
}

export const TEXTE_MAX = 300
export const VALIDITE_MIN = 10
export const VALIDITE_MAX = 86_400
export const VALIDITE_DEFAUT = 600
export const CLE_MAX = 100
/** Annonces en attente au plus : au-delà, le producteur reçoit un refus plutôt que de noyer le haut-parleur. */
export const ATTENTE_MAX = 50
/** Une annonce reste affichable à l'écran ce nombre de secondes après le début de la voix (la modale couvre la voix). */
export const AFFICHAGE_SECONDES = 60
/** Annonces gardées au total (les lues restent jusqu'à leur expiration, pour qu'un « lue » rejoué reste valable). */
const TOTAL_MAX = 200

export class ErreurAnnonce extends Error {
  constructor(
    public statut: 400 | 429,
    message: string
  ) {
    super(message)
  }
}

export interface NouvelleAnnonce {
  texte: unknown
  priorite?: unknown
  valideSecondes?: unknown
  cle?: unknown
}

/** Remplace les retours à la ligne et tabulations par une espace, retire les autres caractères de contrôle. */
export function nettoyerTexte(brut: string): string {
  return (
    brut
      .replace(/[\r\n\t]+/g, ' ')
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001f\u007f-\u009f]/g, '')
      .replace(/\p{Cf}/gu, '') // caractères de format invisibles (espace de largeur nulle…) : Piper ne dirait rien
      .replace(/ {2,}/g, ' ')
      .trim()
  )
}

/**
 * File d'annonces à lire à voix haute (webhook d'abview, lecteur sur le Pi).
 * Elle est gardée dans le volume des données : un redémarrage du serveur ne perd pas les annonces en attente.
 *
 * Tout est synchrone, sans `await` entre la lecture et l'écriture : Node n'exécute qu'une requête à la fois à cet endroit,
 * donc deux envois simultanés ne se marchent pas dessus. Cela suppose un seul processus serveur (c'est le cas) et le
 * nom fixe du fichier temporaire ci-dessous. Si l'un des deux change, il faut un verrou.
 * Le texte des annonces n'est jamais journalisé.
 */
export default class AnnoncesService {
  private get fichier() {
    return path.join(
      process.env.DONNEES_DIR || path.join(process.cwd(), 'donnees'),
      'annonces.json'
    )
  }

  private lireFichier(): Annonce[] {
    let brut: string
    try {
      brut = fs.readFileSync(this.fichier, 'utf-8')
    } catch {
      return [] // fichier absent : file vide
    }
    try {
      const liste = JSON.parse(brut)
      if (!Array.isArray(liste)) throw new Error('liste attendue')
      return liste
        .filter(
          (a): a is Annonce =>
            a &&
            typeof a.id === 'string' &&
            typeof a.texte === 'string' &&
            (a.priorite === 'normale' || a.priorite === 'haute') &&
            typeof a.creeLe === 'string' &&
            typeof a.expireLe === 'string' &&
            (a.lueLe === null || typeof a.lueLe === 'string') &&
            (a.cle === null || typeof a.cle === 'string') &&
            (a.diteLe === undefined || a.diteLe === null || typeof a.diteLe === 'string')
        )
        .map((a) => ({ ...a, diteLe: a.diteLe ?? null })) // fichiers écrits avant ce champ
    } catch (erreur) {
      // La prochaine écriture écrasera ce fichier : on le dit, sans jamais citer son contenu.
      // Jamais `.message` : celui de JSON.parse cite un morceau du texte du fichier.
      console.warn(`annonces.json illisible, file vide (${(erreur as Error).name})`)
      return []
    }
  }

  private ecrire(liste: Annonce[]) {
    fs.mkdirSync(path.dirname(this.fichier), { recursive: true })
    const temporaire = `${this.fichier}.tmp`
    fs.writeFileSync(temporaire, JSON.stringify(liste))
    fs.renameSync(temporaire, this.fichier) // jamais de fichier à moitié écrit
  }

  private vivantes(maintenant: number): Annonce[] {
    return this.lireFichier().filter((a) => Date.parse(a.expireLe) > maintenant)
  }

  /** Annonces à dire, non lues et non périmées : haute priorité d'abord, puis les plus anciennes. */
  enAttente(maintenant = Date.now()): Annonce[] {
    return this.vivantes(maintenant)
      .filter((a) => a.lueLe === null)
      .sort(
        (a, b) =>
          (a.priorite === 'haute' ? 0 : 1) - (b.priorite === 'haute' ? 0 : 1) ||
          Date.parse(a.creeLe) - Date.parse(b.creeLe)
      )
  }

  /** Ajoute une annonce. Rend l'annonce et `creee: false` si la clé existait déjà. */
  ajouter(demande: NouvelleAnnonce, maintenant = Date.now()): { annonce: Annonce; creee: boolean } {
    if (typeof demande.texte !== 'string') throw new ErreurAnnonce(400, 'texte : texte attendu')
    const texte = nettoyerTexte(demande.texte)
    const longueur = [...texte].length // en caractères, pas en unités UTF-16
    if (longueur < 1 || longueur > TEXTE_MAX) {
      throw new ErreurAnnonce(400, `texte : de 1 à ${TEXTE_MAX} caractères attendus`)
    }

    const priorite = demande.priorite === undefined ? 'normale' : demande.priorite
    if (priorite !== 'normale' && priorite !== 'haute') {
      throw new ErreurAnnonce(400, 'priorite : « normale » ou « haute » attendu')
    }

    const validite = demande.valideSecondes === undefined ? VALIDITE_DEFAUT : demande.valideSecondes
    if (
      !Number.isInteger(validite) ||
      (validite as number) < VALIDITE_MIN ||
      (validite as number) > VALIDITE_MAX
    ) {
      throw new ErreurAnnonce(
        400,
        `valideSecondes : entier de ${VALIDITE_MIN} à ${VALIDITE_MAX} attendu`
      )
    }

    let cle: string | null = null
    if (demande.cle !== undefined && demande.cle !== null) {
      if (
        typeof demande.cle !== 'string' ||
        demande.cle.length < 1 ||
        demande.cle.length > CLE_MAX
      ) {
        throw new ErreurAnnonce(400, `cle : texte de 1 à ${CLE_MAX} caractères attendu`)
      }
      cle = demande.cle
    }

    let liste = this.vivantes(maintenant)
    if (cle !== null) {
      const existante = liste.find((a) => a.cle === cle)
      if (existante) return { annonce: existante, creee: false }
    }

    if (liste.filter((a) => a.lueLe === null).length >= ATTENTE_MAX) {
      throw new ErreurAnnonce(429, `trop d'annonces en attente (${ATTENTE_MAX} au plus)`)
    }
    // Garde-fou de taille : on retire d'abord les annonces déjà lues sans clé (rien ne les réclame plus), les plus
    // anciennes d'abord, puis seulement celles qui ont une clé, dont le dédoublonnage dépend.
    if (liste.length >= TOTAL_MAX) {
      const lues = liste
        .filter((a) => a.lueLe !== null)
        .sort(
          (a, b) =>
            (a.cle === null ? 0 : 1) - (b.cle === null ? 0 : 1) ||
            Date.parse(a.lueLe!) - Date.parse(b.lueLe!)
        )
      const retirer = new Set(lues.slice(0, liste.length - TOTAL_MAX + 1).map((a) => a.id))
      liste = liste.filter((a) => !retirer.has(a.id))
    }

    const annonce: Annonce = {
      id: randomUUID(),
      texte,
      priorite,
      creeLe: new Date(maintenant).toISOString(),
      expireLe: new Date(maintenant + (validite as number) * 1000).toISOString(),
      lueLe: null,
      diteLe: null,
      cle,
    }
    this.ecrire([...liste, annonce])
    return { annonce, creee: true }
  }

  /** Marque une annonce comme lue. Rejouable : une annonce déjà lue reste lue (gardée jusqu'à son expiration). null si inconnue. */
  marquerLue(id: string, maintenant = Date.now()): Annonce | null {
    const liste = this.vivantes(maintenant)
    const annonce = liste.find((a) => a.id === id)
    if (!annonce) return null
    if (annonce.lueLe === null) {
      annonce.lueLe = new Date(maintenant).toISOString()
      this.ecrire(liste)
    }
    return annonce
  }

  /**
   * Le lecteur commence à dire l'annonce : l'écran peut afficher la modale et réveiller l'écran.
   * Rejouable (une relecture après panne ne change pas l'heure). null si l'annonce est inconnue ou périmée.
   */
  marquerDite(id: string, maintenant = Date.now()): Annonce | null {
    const liste = this.vivantes(maintenant)
    const annonce = liste.find((a) => a.id === id)
    if (!annonce) return null
    if (annonce.diteLe === null) {
      annonce.diteLe = new Date(maintenant).toISOString()
      this.ecrire(liste)
    }
    return annonce
  }

  /**
   * Ce que l'écran a le droit de voir sans jeton : les annonces dont la voix a commencé depuis moins d'une minute et n'est pas finie,
   * avec le seul texte, la priorité et l'identifiant (jamais la clé ni l'historique). Filtré ici, avec l'horloge du serveur.
   */
  affichage(
    maintenant = Date.now()
  ): { id: string; texte: string; priorite: Priorite; diteLe: string }[] {
    return this.vivantes(maintenant)
      .filter(
        // Une annonce lue (la voix est finie, le lecteur l'a marquée) n'est plus rendue : l'écran ferme alors sa modale
        (a) =>
          a.diteLe !== null &&
          a.lueLe === null &&
          maintenant - Date.parse(a.diteLe) < AFFICHAGE_SECONDES * 1000
      )
      .sort((a, b) => Date.parse(a.diteLe!) - Date.parse(b.diteLe!))
      .map((a) => ({ id: a.id, texte: a.texte, priorite: a.priorite, diteLe: a.diteLe! }))
  }

  /** Retire les annonces en attente (ni dites ni lues) que `filtre` désigne. Rend leur nombre. */
  retirerEnAttente(filtre: (a: Annonce) => boolean, maintenant = Date.now()): number {
    const liste = this.vivantes(maintenant)
    const gardees = liste.filter((a) => !(a.lueLe === null && a.diteLe === null && filtre(a)))
    if (gardees.length !== liste.length) this.ecrire(gardees)
    return liste.length - gardees.length
  }
}
