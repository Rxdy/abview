// app/services/weather.ts
import axios from 'axios'
import StatsService from '#services/stats'
import { updateGlobalLastRefresh } from '#start/routes'

export interface WeatherDay {
  date: string
  temp: number
  tempMin: number
  tempMax: number
  feelsLike: number
  humidity: number
  precip: number
  precipProb: number
  windSpeed: number
  windGust: number
  description: string
  icon: string
  sunrise: string
  sunset: string
}

export interface WeatherData {
  location: string
  timezone: string
  current: {
    datetime: string
    temperature: number
    feelsLike: number
    humidity: number
    windSpeed: number
    windGust: number
    windDirection: number
    pressure: number
    visibility: number
    cloudCover: number
    uvIndex: number
    conditions: string
    icon: string
    sunrise: string
    sunset: string
  }
  forecast: WeatherDay[]
  lastUpdate: string
  /** Vrai quand le service est injoignable et que ces données sont les dernières connues (plus vieilles que le cache de 5 min). */
  stale?: boolean
}

export default class WeatherService {
  // Clé Visual Crossing : VISUAL_CROSSING_API_KEY (l'ancien nom OPENWEATHER_API_KEY reste accepté le temps de la migration)
  private get apiKey() {
    return process.env.VISUAL_CROSSING_API_KEY || process.env.OPENWEATHER_API_KEY || ''
  }
  // Ville interrogée : WEATHER_LOCATION (nom de lieu ou « latitude,longitude »), sinon la ville d'origine
  private get location() {
    return process.env.WEATHER_LOCATION || 'saint just saint rambert'
  }
  private baseUrl =
    'https://weather.visualcrossing.com/VisualCrossingWebServices/rest/services/timeline'
  private lastRefresh: number = 0
  private refreshInterval = 5 * 60 * 1000 // 5 minutes en ms
  private cachedData: WeatherData | null = null
  // Quand le service est en panne : on garde les dernières données et on ne le sollicite pas plus d'une fois par minute
  private lastFailure = 0
  private retryAfterFailure = 60 * 1000
  private statsService = new StatsService()

  async getWeather(): Promise<WeatherData | null> {
    const now = Date.now()

    // Si pas de cache ou cache expiré → fetch API (sauf juste après un échec)
    const expire = !this.cachedData || now - this.lastRefresh > this.refreshInterval
    if (expire && now - this.lastFailure >= this.retryAfterFailure) {
      try {
        const url = `${this.baseUrl}/${encodeURIComponent(this.location)}?unitGroup=metric&key=${this.apiKey}&contentType=json`
        const response = await axios.get(url)
        const data = response.data

        const current = {
          datetime: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
          temperature: data.currentConditions.temp,
          feelsLike: data.currentConditions.feelslike,
          humidity: data.currentConditions.humidity,
          windSpeed: data.currentConditions.windspeed,
          windGust: data.currentConditions.windgust,
          windDirection: data.currentConditions.winddir,
          pressure: data.currentConditions.pressure,
          visibility: data.currentConditions.visibility,
          cloudCover: data.currentConditions.cloudcover,
          uvIndex: data.currentConditions.uvindex,
          conditions: data.currentConditions.conditions,
          icon: data.currentConditions.icon,
          sunrise: data.currentConditions.sunrise,
          sunset: data.currentConditions.sunset,
        }

        const forecast = data.days.slice(0).map((day: any) => ({
          date: day.datetime,
          temp: day.temp,
          tempMin: day.tempmin,
          tempMax: day.tempmax,
          feelsLike: day.feelslike,
          humidity: day.humidity,
          precip: day.precip,
          precipProb: day.precipprob,
          windSpeed: day.windspeed,
          windGust: day.windgust,
          description: day.conditions,
          icon: day.icon,
          sunrise: day.sunrise,
          sunset: day.sunset,
        }))

        // On met à jour le cache avec lastUpdate fixé une seule fois
        this.cachedData = {
          location: data.resolvedAddress,
          timezone: data.timezone,
          current,
          forecast,
          lastUpdate: new Date(now).toISOString(),
        }
        this.lastRefresh = now
        this.lastFailure = 0
        updateGlobalLastRefresh() // Mettre à jour le lastRefresh global

        // Enregistrer les données météo quotidiennes pour les stats
        // Utiliser les données du forecast[0] (aujourd'hui) au lieu des currentConditions
        if (forecast.length > 0) {
          this.statsService.recordWeatherDay(forecast[0])
        }
      } catch (error) {
        // Jamais l'objet d'erreur entier : celui d'axios contient l'adresse demandée, donc la clé de l'API
        console.error(
          'Erreur récupération météo :',
          error instanceof Error ? error.message : 'erreur inconnue'
        )
        this.lastFailure = now
      }
    }

    if (!this.cachedData) return null
    // Retourne le cache tel quel avec le datetime du dernier vrai refresh (pas l'heure actuelle). Si le service est en panne, ce sont
    // les dernières données connues : on le signale (stale) plutôt que de ne rien afficher.
    return now - this.lastRefresh > this.refreshInterval
      ? { ...this.cachedData, stale: true }
      : this.cachedData
  }

  // Rafraîchissement automatique toutes les 10 minutes
  static startRefresh() {
    const service = new WeatherService()
    setInterval(
      async () => {
        await service.getWeather()
      },
      10 * 60 * 1000
    )
  }
}
