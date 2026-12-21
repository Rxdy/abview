import fs from 'node:fs'
import path from 'node:path'
import { ecrireArchive } from '#services/stats/archive_file'
import type { WeatherDayStats, WeatherYearStats } from '#services/stats/types'
import { ecrireAtomique } from '#services/fichier_atomique'

/**
 * Statistiques annuelles de la météo : une entrée par jour, agrégats de l'année, archivage de fin d'année.
 * Les données vivent dans `weather-yearly-stats.json` (année en cours) et `weather-yearly-stats-AAAA.json` (années archivées).
 */
export default class WeatherStatsStore {
  private weatherStatsFile: string

  constructor(private statsDir: string) {
    fs.mkdirSync(statsDir, { recursive: true })
    this.weatherStatsFile = path.join(statsDir, 'weather-yearly-stats.json')
    if (!fs.existsSync(this.weatherStatsFile)) {
      this.saveWeatherStats({
        year: new Date().getFullYear(),
        days: [],
        averageTemp: 15,
        rainyDays: 0,
        sunnyDays: 0,
        description: 'ensoleillée',
      })
    }
  }

  public loadWeatherStats(): WeatherYearStats {
    const currentYear = new Date().getFullYear()
    try {
      const data = fs.readFileSync(this.weatherStatsFile, 'utf8')
      const stats = JSON.parse(data)

      // If file is from a previous year, archive it and return a fresh one
      if (stats.year && stats.year !== currentYear) {
        const archiveFile = path.join(this.statsDir, `weather-yearly-stats-${stats.year}.json`)
        ecrireArchive(archiveFile, stats)
        console.log(`📦 Données météo de l'année ${stats.year} archivées automatiquement`)
        const newStats: WeatherYearStats = {
          year: currentYear,
          days: [],
          averageTemp: 15,
          rainyDays: 0,
          sunnyDays: 0,
          description: 'ensoleillée',
        }
        this.saveWeatherStats(newStats)
        return newStats
      }

      return stats
    } catch (error) {
      console.error('Error loading weather stats:', error)
      return {
        year: currentYear,
        days: [],
        averageTemp: 15,
        rainyDays: 0,
        sunnyDays: 0,
        description: 'ensoleillée',
      }
    }
  }

  private saveWeatherStats(stats: WeatherYearStats): void {
    try {
      ecrireAtomique(this.weatherStatsFile, JSON.stringify(stats, null, 2))
    } catch (error) {
      console.error('Error saving weather stats:', error)
    }
  }

  public recordWeatherDay(weatherDay: any): void {
    const stats = this.loadWeatherStats()
    const today = new Date().toLocaleDateString('sv-SE') // YYYY-MM-DD, date locale (et non UTC : minuit en France est la veille en UTC)

    // Check if we already have data for today
    const existingDay = stats.days.find((d) => d.date === today)
    if (existingDay) {
      return // Already recorded for today
    }

    const isRainy =
      weatherDay.description.toLowerCase().includes('rain') ||
      weatherDay.description.toLowerCase().includes('pluie') ||
      weatherDay.description.toLowerCase().includes('snow') ||
      weatherDay.icon.includes('rain') ||
      weatherDay.icon.includes('snow')

    const isSunny =
      weatherDay.description.toLowerCase().includes('clear') ||
      weatherDay.icon.includes('clear') ||
      weatherDay.icon === 'clear-day'

    const dayStats: WeatherDayStats = {
      date: today,
      temp: weatherDay.temp,
      tempMin: weatherDay.tempMin,
      tempMax: weatherDay.tempMax,
      feelsLike: weatherDay.feelsLike,
      humidity: weatherDay.humidity,
      precip: weatherDay.precip,
      precipProb: weatherDay.precipProb,
      windSpeed: weatherDay.windSpeed,
      windGust: weatherDay.windGust,
      description: weatherDay.description,
      icon: weatherDay.icon,
      sunrise: weatherDay.sunrise,
      sunset: weatherDay.sunset,
      isRainy,
      isSunny,
    }

    stats.days.push(dayStats)

    // Recalculate aggregates
    stats.averageTemp = stats.days.reduce((sum, day) => sum + day.temp, 0) / stats.days.length
    stats.rainyDays = stats.days.filter((d) => d.isRainy).length
    stats.sunnyDays = stats.days.filter((d) => d.isSunny).length

    // Generate description
    const totalDays = stats.days.length
    const sunnyPercentage = (stats.sunnyDays / totalDays) * 100
    const rainyPercentage = (stats.rainyDays / totalDays) * 100

    if (sunnyPercentage > 60) {
      stats.description = 'très ensoleillée'
    } else if (sunnyPercentage > 40) {
      stats.description = 'ensoleillée avec quelques nuages'
    } else if (rainyPercentage > 40) {
      stats.description = 'pluvieuse'
    } else {
      stats.description = 'variable'
    }

    this.saveWeatherStats(stats)
  }

  /** Statistiques météo de l'année en cours (non archivées). */
  public getCurrentYearWeatherStats(): WeatherYearStats {
    return this.loadWeatherStats()
  }

  public getPastYearWeatherStats(): WeatherYearStats | null {
    // Le 1er janvier à minuit, l'archive n'existe pas encore : la lecture du fichier courant la crée
    this.loadWeatherStats()
    const currentYear = new Date().getFullYear()
    const pastYear = currentYear - 1
    const statsFile = path.join(this.statsDir, `weather-yearly-stats-${pastYear}.json`)

    console.log(`🌤️ Looking for weather stats file: ${statsFile}`)
    console.log(`📅 Current year: ${currentYear}, Past year: ${pastYear}`)
    console.log(`📁 Stats dir: ${this.statsDir}`)
    console.log(`📄 File exists: ${fs.existsSync(statsFile)}`)

    if (fs.existsSync(statsFile)) {
      try {
        const data = fs.readFileSync(statsFile, 'utf8')
        const stats = JSON.parse(data)
        console.log(`✅ Loaded weather stats for ${pastYear}:`, {
          days: stats.days?.length || 0,
          averageTemp: stats.averageTemp,
          rainyDays: stats.rainyDays,
          sunnyDays: stats.sunnyDays,
        })
        return stats
      } catch (error) {
        console.error('❌ Error loading past year weather stats:', error)
        return null
      }
    }

    // Pas d'archive : aucune donnée à présenter
    return null
  }

  /**
   * Archive la météo d'une année révolue puis repart de zéro : `loadWeatherStats` s'en charge dès qu'elle lit
   * un fichier d'une année passée, sans jamais écraser une archive existante. Rien n'est archivé avant le 1er janvier.
   */
  public archiveWeatherCurrentYear(): void {
    this.loadWeatherStats()
  }

  public cleanOldWeatherData(): void {
    const currentMonth = new Date().getMonth() + 1 // getMonth() returns 0-11, we want 1-12

    if (currentMonth === 2) {
      // February
      const stats = this.loadWeatherStats()
      stats.days = [] // Clear all weather data
      stats.averageTemp = 15
      stats.rainyDays = 0
      stats.sunnyDays = 0
      stats.description = 'ensoleillée'
      this.saveWeatherStats(stats)
      console.log('🧹 Données météo anciennes supprimées (février)')
    }
  }
}
