import { autoriser } from '#services/administration'
import type { HttpContext } from '@adonisjs/core/http'
import GoogleCalendarService from '#services/calendar'
import GoogleTasksService from '#services/tasks'
import StatsService from '#services/stats'
import { globalLastRefresh } from '#start/routes'

// Instances singleton pour éviter les dépendances circulaires
let calendarServiceInstance: GoogleCalendarService | null = null
let tasksServiceInstance: GoogleTasksService | null = null
let statsServiceInstance: StatsService | null = null

function getCalendarService(): GoogleCalendarService {
  if (!calendarServiceInstance) {
    calendarServiceInstance = new GoogleCalendarService()
  }
  return calendarServiceInstance
}

function getTasksService(): GoogleTasksService {
  if (!tasksServiceInstance) {
    tasksServiceInstance = new GoogleTasksService()
  }
  return tasksServiceInstance
}

function getStatsService(): StatsService {
  if (!statsServiceInstance) {
    statsServiceInstance = new StatsService()
  }
  return statsServiceInstance
}

export default class GoogleDataController {
  public async getCalendarEvents({ response }: HttpContext) {
    const calendarService = getCalendarService()
    const events = await calendarService.listEvents()
    // Déplier les événements all-day multi-jours en un événement par jour
    const expandedEvents = events.flatMap((event) => {
      // On ne déplie que les événements all-day (date sans T) et vraiment multi-jours
      const isAllDay =
        typeof event.start === 'string' &&
        !event.start.includes('T') &&
        typeof event.end === 'string' &&
        !event.end.includes('T')
      if (isAllDay) {
        const start = new Date(event.start)
        const end = new Date(event.end)
        // Calculer la différence en jours
        const diffTime = Math.abs(end.getTime() - start.getTime())
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))

        // Ne déplier que si c'est vraiment multi-jours (différence > 1 jour)
        if (diffDays > 1) {
          // Google Calendar: end est exclusif
          const days = []
          for (let d = new Date(start); d < end; d.setDate(d.getDate() + 1)) {
            const dateStr = d.toISOString().split('T')[0]
            days.push({
              ...event,
              id: `${event.id}_${dateStr}`,
              start: dateStr,
              end: dateStr,
            })
          }
          return days
        }
      }
      return [event]
    })

    // Supprimer les doublons basés sur l'ID
    const seenIds = new Set<string>()
    const uniqueEvents = expandedEvents.filter((event) => {
      if (seenIds.has(event.id)) {
        return false
      }
      seenIds.add(event.id)
      return true
    })

    return response.json({
      events: uniqueEvents,
      lastRefresh: globalLastRefresh,
    })
  }

  public async getPastYearCalendarEvents(ctx: HttpContext) {
    const { response } = ctx
    if (!autoriser(ctx)) return
    const calendarService = getCalendarService()
    const events = await calendarService.listPastYearEvents()
    return response.json({
      events,
    })
  }

  public async getPastYearWeatherStats(ctx: HttpContext) {
    const { response } = ctx
    if (!autoriser(ctx)) return
    const statsService = getStatsService()
    const stats = statsService.getPastYearWeatherStats()
    return response.json({
      stats,
    })
  }

  public async getPastYearStats(ctx: HttpContext) {
    const { response } = ctx
    if (!autoriser(ctx)) return
    const statsService = getStatsService()
    const stats = statsService.getPastYearStats()
    return response.json({
      stats,
    })
  }

  public async getTasks({ response }: HttpContext) {
    const tasksService = getTasksService()
    const lists = await tasksService.listAllTasks()
    return response.json({
      lists,
      lastRefresh: globalLastRefresh,
    })
  }

  public async updateTask({ request, response }: HttpContext) {
    const tasksService = getTasksService()
    const taskId = request.param('id')
    const { status } = request.only(['status'])
    // Seuls deux statuts existent chez Google Tasks : on n'envoie jamais autre chose
    if (status !== 'needsAction' && status !== 'completed') {
      return response.status(400).json({ error: 'Statut invalide' })
    }
    const success = await tasksService.updateTask(taskId, status)
    if (success) {
      return response.json({ success: true })
    } else {
      return response.status(404).json({ error: 'Task not found' })
    }
  }

  public async getRecapData({ response }: HttpContext) {
    try {
      const statsService = getStatsService()
      const calendarService = getCalendarService()

      // Lire les données archivées de l'année passée
      const pastYearStats = statsService.getPastYearStats()
      const weatherStats = statsService.getPastYearWeatherStats()
      // Une panne de Google ne doit pas faire perdre les tâches et la météo : sans événements, l'écran saute cette diapositive
      let events: Awaited<ReturnType<typeof calendarService.listPastYearEvents>> = []
      try {
        events = await calendarService.listPastYearEvents()
      } catch (error) {
        console.error('Recap : événements indisponibles', error)
      }

      return response.json({
        year: new Date().getFullYear() - 1, // Année passée
        tasks: pastYearStats, // Données archivées de l'année passée, null sans archive
        weather: weatherStats, // Données archivées de l'année passée, null sans archive
        events: events, // Événements archivés de l'année civile passée
        // Quelle source a des données : l'écran saute les diapositives sans données au lieu d'afficher des valeurs inventées
        disponible: {
          tasks: Boolean(pastYearStats && pastYearStats.tasks?.length),
          weather: Boolean(weatherStats && weatherStats.days?.length),
          events: events.length > 0,
        },
        generatedAt: new Date().toISOString(),
      })
    } catch (error) {
      console.error('Error getting recap data:', error)
      return response.status(500).json({ error: 'Failed to load recap data' })
    }
  }
}
