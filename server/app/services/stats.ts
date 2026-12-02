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

  public checkAndArchiveIfNeeded(): void {
    const now = new Date()
    const currentYear = now.getFullYear()
    const currentMonth = now.getMonth() + 1 // 1-12
    const currentDay = now.getDate()

    // Archive le 31 décembre, ou tout de suite si les statistiques en cours sont celles d'une année révolue (serveur arrêté le 31)
    // (la météo se rattrape seule : loadWeatherStats archive une année révolue dès qu'elle la lit)
    if (currentMonth === 12 && currentDay === 31) {
      console.log(`📅 Fin d'année ${currentYear} détectée - archivage des données...`)
      this.archiveCurrentYear()
    } else if (this.taches.loadStats().year < currentYear) {
      console.log('📅 Statistiques d’une année révolue détectées - archivage en rattrapage...')
      this.archiveTaskStats()
      this.meteo.loadWeatherStats()
    }
  }

  // Vérification automatique quotidienne de l'archivage
  static startArchivingCheck() {
    const service = new StatsService()
    // Vérifier une fois par jour (toutes les 24 heures)
    setInterval(
      () => {
        service.checkAndArchiveIfNeeded()
      },
      24 * 60 * 60 * 1000
    )

    // Vérifier immédiatement au démarrage
    service.checkAndArchiveIfNeeded()
  }
}
