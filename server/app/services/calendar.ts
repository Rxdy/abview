import fs from 'node:fs'
import path from 'node:path'
import { google } from 'googleapis'
import { updateGlobalLastRefresh } from '#start/routes'
import { dossierRecap } from '#services/recap_dir'
import { ecrireAtomique } from '#services/fichier_atomique'

export interface Event {
  id: string
  summary: string
  start: string
  end: string
  description: string
  location: string
  // Catégorie déclarée par l'outil qui a écrit l'événement (propriété privée « categorie »,
  // posée par exemple par planning-relay), sinon null
  categorie: string | null
  // Couleur choisie dans Google Agenda (colorId « 1 » à « 11 »), sinon null
  couleur: string | null
}

function versEvenement(e: any): Event {
  return {
    id: e.id,
    summary: e.summary || '',
    start: e.start?.dateTime || e.start?.date || '',
    end: e.end?.dateTime || e.end?.date || '',
    description: e.description || '',
    location: e.location || '',
    categorie: e.extendedProperties?.private?.categorie || null,
    couleur: e.colorId || null,
  }
}
export default class GoogleCalendarService {
  private calendar: any
  private cachedEvents: Event[] = []
  private lastRefresh: number = 0
  // Un événement ajouté dans Google Agenda apparaît au plus ~1 min après sur l'écran (avec le cycle de 30 s de la page).
  // Coût : 1 appel par rafraîchissement, soit au plus 2 880 par jour.
  private refreshInterval = 30 * 1000
  // Appel en cours : les requêtes simultanées l'attendent au lieu de relancer Google
  private enCours: Promise<Event[]> | null = null

  private async getAuthClient() {
    const clientId = process.env.GOOGLE_CLIENT_ID!
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET!
    const redirectUri = process.env.GOOGLE_REDIRECT_URI!

    const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri)

    // Le jeton de rafraîchissement vient de l'environnement (fichier .env)
    oauth2Client.setCredentials({
      refresh_token: process.env.GOOGLE_REFRESH_TOKEN,
      expiry_date: 0,
    })

    return oauth2Client
  }

  private async fetchEvents(calendarId = 'primary', maxResults = 100): Promise<Event[]> {
    if (!this.calendar) {
      const authClient = await this.getAuthClient()
      this.calendar = google.calendar({ version: 'v3', auth: authClient })
    }
    // Récupérer les événements des 8 prochains jours
    const now = new Date()
    const eightDaysLater = new Date(now)
    eightDaysLater.setDate(now.getDate() + 8)
    const res = await this.calendar.events.list({
      calendarId,
      maxResults,
      singleEvents: true,
      orderBy: 'startTime',
      timeMin: now.toISOString(),
      timeMax: eightDaysLater.toISOString(),
    })
    return (res.data.items || []).map(versEvenement)
  }

  /** Dossier des archives annuelles (gardées hors du dépôt : voir .gitignore). */
  dossierArchives = dossierRecap()

  private fichierArchive(annee: number): string {
    return path.join(this.dossierArchives, `events-${annee}.json`)
  }

  /** Tous les événements de l'année civile (1er janvier au 31 décembre), page par page. */
  private async fetchYearEvents(annee: number, calendarId = 'primary'): Promise<Event[]> {
    if (!this.calendar) {
      const authClient = await this.getAuthClient()
      this.calendar = google.calendar({ version: 'v3', auth: authClient })
    }
    const evenements: Event[] = []
    let pageToken: string | undefined
    do {
      const res: any = await this.calendar.events.list({
        calendarId,
        maxResults: 250,
        singleEvents: true,
        orderBy: 'startTime',
        timeMin: new Date(annee, 0, 1).toISOString(),
        timeMax: new Date(annee + 1, 0, 1).toISOString(),
        pageToken,
      })
      evenements.push(...(res.data.items || []).map(versEvenement))
      pageToken = res.data.nextPageToken || undefined
    } while (pageToken)
    return evenements
  }

  /** Relit l'année auprès de Google et la garde dans un fichier : le récap annuel ne dépend plus d'un appel en direct. */
  async archiveYearEvents(annee: number, calendarId = 'primary'): Promise<Event[]> {
    const evenements = await this.fetchYearEvents(annee, calendarId)
    fs.mkdirSync(this.dossierArchives, { recursive: true })
    ecrireAtomique(this.fichierArchive(annee), JSON.stringify(evenements))
    return evenements
  }

  /**
   * Garde l'agenda de l'année qui se termine : toutes les heures le 31 décembre, et une dernière fois le 1er janvier si l'archive date
   * d'avant minuit. À lancer régulièrement ; ne fait rien les autres jours.
   */
  async archiverSiNecessaire(maintenant = new Date(), calendarId = 'primary'): Promise<boolean> {
    const annee = maintenant.getFullYear()
    if (maintenant.getMonth() === 11 && maintenant.getDate() === 31) {
      await this.archiveYearEvents(annee, calendarId)
      return true
    }
    if (maintenant.getMonth() === 0 && maintenant.getDate() === 1) {
      const fichier = this.fichierArchive(annee - 1)
      const debutAnnee = new Date(annee, 0, 1).getTime()
      if (!fs.existsSync(fichier) || fs.statSync(fichier).mtimeMs < debutAnnee) {
        await this.archiveYearEvents(annee - 1, calendarId)
        return true
      }
    }
    return false
  }

  static startArchivingCheck() {
    const service = new GoogleCalendarService()
    const verifier = () => {
      service
        .archiverSiNecessaire()
        .catch((error) => console.error('Archivage des événements impossible :', error))
    }
    setInterval(verifier, 60 * 60 * 1000)
    verifier()
  }

  async listEvents(calendarId = 'primary', maxResults = 100): Promise<Event[]> {
    const now = Date.now()
    if (now - this.lastRefresh > this.refreshInterval || this.cachedEvents.length === 0) {
      if (!this.enCours) {
        this.enCours = this.fetchEvents(calendarId, maxResults)
          .then((events) => {
            this.cachedEvents = events
            this.lastRefresh = Date.now()
            updateGlobalLastRefresh() // Mettre à jour le lastRefresh global
            return events
          })
          .finally(() => {
            this.enCours = null
          })
      }
      await this.enCours
    }
    return this.cachedEvents
  }

  /** Événements de l'année civile écoulée : lus dans l'archive, ou archivés à la première demande si elle manque. */
  async listPastYearEvents(calendarId = 'primary', _maxResults = 1000): Promise<Event[]> {
    const annee = new Date().getFullYear() - 1
    const fichier = this.fichierArchive(annee)
    if (fs.existsSync(fichier)) {
      try {
        return JSON.parse(fs.readFileSync(fichier, 'utf8'))
      } catch {
        // archive illisible : on la refait
      }
    }
    return this.archiveYearEvents(annee, calendarId)
  }

  getLastRefresh(): Date | null {
    return this.lastRefresh ? new Date(this.lastRefresh) : null
  }
}
