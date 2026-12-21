import GoogleCalendarService, { type Event } from '#services/calendar'
import AnnoncesService from '#services/annonces'

const MINUTE = 60_000
const UNE_HEURE = 60 * MINUTE
const UNE_DEMI_HEURE = 30 * MINUTE
const MARGE_1H = 5 * MINUTE
/**
 * Temps entre le dépôt d'un rappel et le début de la voix : le lecteur relève la file toutes les 3 s, prévient l'écran
 * puis attend 4 s avant de parler. Le rappel est déposé ce temps plus tôt pour que la voix tombe à l'heure pile.
 */
const AVANCE = 8_000
/** Pas de voix la nuit : de 22 h à 8 h (heure de Paris), aucun rappel n'est déposé. */
const SILENCE_DE = 22
const SILENCE_A = 8
/** Catégories jamais annoncées : postes de travail et périscolaire. */
const CATEGORIES_MUETTES = new Set(['travail', 'periscolaire'])

const heureLocale = (date: Date): { h: number; m: number } => {
  const parties = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(date)
  const lire = (type: string) => Number(parties.find((p) => p.type === type)?.value ?? 0)
  return { h: lire('hour'), m: lire('minute') }
}

/** « 10 heures 30 », « 18 heures » : la forme que Piper dit correctement. */
export const direHeure = (date: Date): string => {
  const { h, m } = heureLocale(date)
  return m === 0 ? `${h} heures` : `${h} heures ${m}`
}

/** Secondes avant 22 h (début du silence) ; 0 une fois le silence commencé. */
const secondesAvantSilence = (maintenant: Date): number => {
  const { h, m } = heureLocale(maintenant)
  return Math.max(0, ((SILENCE_DE - h) * 60 - m) * 60)
}

/** Durée de validité d'une annonce : jamais au-delà de `finMs` (heure où elle serait fausse) ni du silence de nuit. */
const validite = (maintenant: Date, finMs: number): number => {
  const jusquaFin = Math.floor((finMs - maintenant.getTime()) / 1000)
  return Math.max(10, Math.min(jusquaFin, secondesAvantSilence(maintenant), 86_400))
}

const enSilence = (maintenant: Date): boolean => {
  const { h } = heureLocale(maintenant)
  return h >= SILENCE_DE || h < SILENCE_A
}

export interface RappelAAnnoncer {
  cle: string
  texte: string
  valideSecondes: number
}

/**
 * Rappels à déposer maintenant. Pur : ne dépend que des événements et de l'heure.
 * - Événement horodaté (pas de journée entière), ni poste de travail ni périscolaire : « dans 60 minutes » à l'heure pile (une heure avant la voix),
 *   puis « dans 30 minutes » à 30 minutes pile ; en retard, le délai réel est dit.
 * La clé (événement, heure de début, type) évite tout doublon : un événement déplacé est rappelé à sa nouvelle heure.
 */
export function rappelsDus(evenements: Event[], maintenant: Date): RappelAAnnoncer[] {
  if (enSilence(maintenant)) return []
  const rappels: RappelAAnnoncer[] = []
  for (const e of evenements) {
    if (!e.start || !e.start.includes('T')) continue // journée entière : pas d'heure de rappel
    const debut = new Date(e.start)
    if (Number.isNaN(debut.getTime())) continue
    // Délai restant au moment où la voix commencera
    const delai = debut.getTime() - maintenant.getTime() - AVANCE
    if (delai <= 0) continue

    if (e.categorie && CATEGORIES_MUETTES.has(e.categorie)) continue
    const titre = (e.summary || 'Événement')
      .replace(/\s+/g, ' ')
      .replace(/\s*—\s*/g, ', ')
      .trim() // « Poubelle — Jaune » : « Poubelle, Jaune »
    let type: '1h' | '30min' | null = null
    if (delai <= UNE_DEMI_HEURE) type = '30min'
    // Le rappel « 1 h » part dès qu'il reste une heure, s'il reste de la marge avant le « 30 min » (pas deux annonces à une minute d'écart)
    else if (delai <= UNE_HEURE && delai > UNE_DEMI_HEURE + MARGE_1H) type = '1h'
    if (!type) continue
    // Après un redémarrage ou pour un événement ajouté tard, le rappel part en retard : il dit toujours le délai réel
    const minutes = Math.max(1, Math.round(delai / MINUTE))
    const quand = `dans ${minutes} ${minutes > 1 ? 'minutes' : 'minute'}`
    rappels.push({
      cle: `rappel:${e.id}:${e.start}:${type}`,
      texte: `Rappel : ${titre}, à ${direHeure(debut)}, ${quand}.`,
      // Le « 1 h » n'est plus vrai passé le seuil « 30 min » ; le « 30 min » ne l'est plus à l'heure de l'événement
      valideSecondes: validite(
        maintenant,
        debut.getTime() - AVANCE - (type === '1h' ? UNE_DEMI_HEURE : 0)
      ),
    })
  }
  return rappels
}

/**
 * Dépose dans la file d'annonces les rappels d'agenda : le lecteur du Pi les dit, l'écran affiche alors la modale.
 * Une seule source pour la voix et la modale. Le texte des annonces n'est jamais journalisé.
 */
export default class RappelsAgenda {
  private evenements: Event[] = []

  constructor(
    private agenda: Pick<GoogleCalendarService, 'listEvents'> = new GoogleCalendarService(),
    private annonces = new AnnoncesService()
  ) {}

  /** Relit l'agenda (appel réseau, espacé). */
  async actualiser(): Promise<void> {
    this.evenements = await this.agenda.listEvents()
  }

  /** Dépose les rappels dus d'après l'agenda déjà relu : sans réseau, appelée chaque seconde pour tomber à l'heure pile. */
  evaluer(maintenant = new Date()): number {
    const dus = rappelsDus(this.evenements, maintenant)
    // Un événement déplacé ou supprimé, un seuil dépassé ou la nuit qui tombe : l'ancien rappel pas encore dit n'a plus lieu d'être
    const cles = new Set(dus.map((r) => r.cle))
    this.annonces.retirerEnAttente(
      (a) => typeof a.cle === 'string' && a.cle.startsWith('rappel:') && !cles.has(a.cle),
      maintenant.getTime()
    )
    let deposes = 0
    for (const rappel of dus) {
      try {
        const { creee } = this.annonces.ajouter(
          { texte: rappel.texte, cle: rappel.cle, valideSecondes: rappel.valideSecondes },
          maintenant.getTime()
        )
        if (creee) deposes++
      } catch (erreur) {
        // File pleine (429) ou texte refusé : on réessaiera au prochain tour, sans citer le texte
        console.warn(`rappel d'agenda non déposé (${(erreur as Error).name})`)
      }
    }
    return deposes
  }

  async verifier(maintenant = new Date()): Promise<number> {
    await this.actualiser()
    return this.evaluer(maintenant)
  }

  /**
   * Le serveur agit seul : l'agenda est relu toutes les 30 s, les seuils sont évalués chaque seconde.
   * Rend la fonction qui arrête les deux minuteries.
   */
  static demarrer(
    options: {
      agenda?: Pick<GoogleCalendarService, 'listEvents'>
      annonces?: AnnoncesService
      relectureMs?: number
      evaluationMs?: number
      horloge?: () => Date
    } = {}
  ): () => void {
    const {
      agenda,
      annonces,
      relectureMs = 30_000,
      evaluationMs = 1_000,
      horloge = () => new Date(),
    } = options
    const rappels = new RappelsAgenda(agenda, annonces)
    const relire = () =>
      rappels
        .actualiser()
        .catch((erreur) => console.error("Rappels d'agenda impossibles :", (erreur as Error).name))
    const relecture = setInterval(relire, relectureMs)
    const evaluation = setInterval(() => rappels.evaluer(horloge()), evaluationMs)
    void relire()
    return () => {
      clearInterval(relecture)
      clearInterval(evaluation)
    }
  }
}
