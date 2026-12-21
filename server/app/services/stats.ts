import { dossierRecap } from '#services/recap_dir'
import TaskStatsStore from '#services/stats/task_stats'
import WeatherStatsStore from '#services/stats/weather_stats'
import type { WeatherYearStats, YearStats } from '#services/stats/types'

export * from '#services/stats/types'

/**
 * Statistiques de l'année pour le récap annuel. Façade : les tâches (`stats/task_stats.ts`) et la météo (`stats/weather_stats.ts`)
 * ont chacune leur magasin ; ici restent l'archivage de fin d'année, qui les réunit, et sa vérification quotidienne.
 */
export default class StatsService {
  private statsDir = dossierRecap()
  private taches = new TaskStatsStore(this.statsDir)
  private meteo = new WeatherStatsStore(this.statsDir)

  // --- Tâches
  public getCurrentYearStats(): YearStats {
    return this.taches.getCurrentYearStats()
  }

  public recordTaskCreated(listId: string, listTitle: string, taskId?: string): void {
    this.taches.recordTaskCreated(listId, listTitle, taskId)
  }

  public recordTaskCompleted(listId: string, listTitle: string, taskId?: string): void {
    this.taches.recordTaskCompleted(listId, listTitle, taskId)
  }

  public updateTaskStatsFromCurrentState(taskLists: any[]): void {
    this.taches.updateTaskStatsFromCurrentState(taskLists)
  }

  public getPastYearStats(): YearStats | null {
    return this.taches.getPastYearStats()
  }

  public archiveTaskStats(): void {
    this.taches.archiveTaskStats()
  }

  // --- Météo
  public recordWeatherDay(weatherDay: any): void {
    this.meteo.recordWeatherDay(weatherDay)
  }

  /** Statistiques météo de l'année en cours (non archivées). */
  public getCurrentYearWeatherStats(): WeatherYearStats {
    return this.meteo.getCurrentYearWeatherStats()
  }

  public getPastYearWeatherStats(): WeatherYearStats | null {
    return this.meteo.getPastYearWeatherStats()
  }

  public archiveWeatherCurrentYear(): void {
    this.meteo.archiveWeatherCurrentYear()
  }

  // --- Archivage de fin d'année
  public archiveCurrentYear(): void {
    this.archiveTaskStats()

    // Archive weather data
    this.archiveWeatherCurrentYear()

    // Clean old weather data in February
    this.meteo.cleanOldWeatherData()
  }

  /** Archive les statistiques d'une année révolue, jamais celles de l'année en cours (même le 31 décembre). */
  public checkAndArchiveIfNeeded(): void {
    const currentYear = new Date().getFullYear()

    if (this.taches.loadStats().year < currentYear) {
      console.log('📅 Nouvelle année détectée - archivage des statistiques de l’année écoulée...')
      this.archiveCurrentYear()
    }
    // La météo s'archive seule : loadWeatherStats archive une année révolue dès qu'elle la lit
    this.meteo.loadWeatherStats()
  }

  /** Vérifie à minuit pile, puis toutes les heures en filet de sécurité (serveur arrêté, horloge corrigée tard). */
  static startArchivingCheck() {
    const service = new StatsService()
    const heure = 60 * 60 * 1000

    const programmerMinuit = () => {
      const maintenant = new Date()
      const minuit = new Date(
        maintenant.getFullYear(),
        maintenant.getMonth(),
        maintenant.getDate() + 1,
        0,
        0,
        1
      )
      setTimeout(() => {
        service.checkAndArchiveIfNeeded()
        programmerMinuit()
      }, minuit.getTime() - maintenant.getTime())
    }
    programmerMinuit()

    setInterval(() => service.checkAndArchiveIfNeeded(), heure)

    // Vérifier immédiatement au démarrage
    service.checkAndArchiveIfNeeded()
  }
}
