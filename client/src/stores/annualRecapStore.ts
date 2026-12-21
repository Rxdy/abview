import { defineStore } from 'pinia'
import { calendarService } from '@/services/calendarService'
import { ref, computed } from 'vue'

export interface Event {
  id: string
  summary: string
  start: string
  end: string
  description: string
  location: string
}

export interface UserTaskStats {
  user: string
  totalCreated: number
  totalCompleted: number
  completionRate: number
  lists: {
    listId: string
    listTitle: string
    created: number
    completed: number
  }[]
}

export interface ListStats {
  listTitle: string
  totalTasks: number
  totalCreated: number
  totalCompleted: number
  completionRate: number
  userCount: number
}

export interface TaskStats {
  listId: string
  listTitle: string
  created: number
  completed: number
}

export interface YearStats {
  year: number
  tasks: TaskStats[]
  userStats: UserTaskStats[]
  listStats: ListStats[]
}

/** Un nombre fini, sinon 0 : jamais de « NaN » à l'écran (une température peut être négative). */
function nombreFini(valeur: unknown): number {
  return typeof valeur === 'number' && Number.isFinite(valeur) ? valeur : 0
}

/** Un compteur de jours ou de tâches : fini et positif, sinon 0. Volontairement sans autre règle : une archive valide ne doit jamais être écartée. */
function compteurValide(valeur: unknown): number {
  const n = nombreFini(valeur)
  return n >= 0 ? n : 0
}

export const useAnnualRecapStore = defineStore('annualRecap', () => {
  const pastYearEvents = ref<Event[]>([])
  const pastYearStats = ref<YearStats | null>(null)
  const isLoading = ref(false)
  const error = ref<string | null>(null)

  // Weather stats
  // Aucune valeur inventée : sans archive météo, la diapositive est sautée (voir weatherStats)
  const averageTemp = ref(0)
  const rainyDays = ref(0)
  const sunnyDays = ref(0)
  const weatherDescription = ref('')

  // Weather stats détaillées
  const weatherDays = ref<any[]>([])
  const coldestDay = ref<any>(null)
  const hottestDay = ref<any>(null)
  const rainiestDay = ref<any>(null)

  const totalEvents = computed(() => pastYearEvents.value.length)
  const totalTasksCreated = computed(() => {
    if (!pastYearStats.value) return 0
    return pastYearStats.value.tasks.reduce((sum, stat) => sum + compteurValide(stat.created), 0)
  })
  const totalTasksCompleted = computed(() => {
    if (!pastYearStats.value) return 0
    return pastYearStats.value.tasks.reduce((sum, stat) => sum + compteurValide(stat.completed), 0)
  })

  const eventsByMonth = computed(() => {
    const months: { [key: number]: Event[] } = {}
    pastYearEvents.value.forEach(event => {
      const date = new Date(event.start)
      const month = date.getMonth()
      if (!months[month]) months[month] = []
      months[month].push(event)
    })
    return months
  })

  const tasksByList = computed(() => {
    if (!pastYearStats.value) return []
    return pastYearStats.value.tasks
      .map(task => ({
        ...task,
        completionRate: task.created > 0 ? (task.completed / task.created) * 100 : 0
      }))
      .sort((a, b) => {
        // D'abord trier par nombre total de tâches (descendant)
        if (b.created !== a.created) {
          return b.created - a.created
        }
        // En cas d'égalité, trier par taux de completion (descendant)
        return b.completionRate - a.completionRate
      })
  })

  const userStats = computed(() => {
    if (!pastYearStats.value) return []
    return pastYearStats.value.userStats || []
  })

  const listStats = computed(() => {
    if (!pastYearStats.value) return []
    return pastYearStats.value.listStats || []
  })

  const topUsersByTasks = computed(() => {
    return userStats.value
      .sort((a, b) => b.totalCreated - a.totalCreated)
      .slice(0, 5)
  })

  const topListsByTasks = computed(() => {
    return listStats.value
      .sort((a, b) => b.totalTasks - a.totalTasks)
      .slice(0, 5)
  })

  // Weather computed properties
  const weatherStats = computed(() => {
    if (weatherDays.value.length === 0) return null
    
    const temps = weatherDays.value.map(d => d.temp)
    const coldest = weatherDays.value.reduce((min, day) => day.temp < min.temp ? day : min)
    const hottest = weatherDays.value.reduce((max, day) => day.temp > max.temp ? day : max)
    const rainiest = weatherDays.value.reduce((max, day) => day.precip > max.precip ? day : max)
    
    return {
      averageTemp: temps.reduce((a, b) => a + b, 0) / temps.length,
      coldestDay: coldest,
      hottestDay: hottest,
      rainiestDay: rainiest,
      rainyDays: weatherDays.value.filter(d => d.isRainy).length,
      sunnyDays: weatherDays.value.filter(d => d.isSunny).length,
      totalDays: weatherDays.value.length,
      days: weatherDays.value
    }
  })

  async function fetchPastYearData() {
    isLoading.value = true
    error.value = null

    try {
      const recapData = await calendarService.getRecapData()
      
      // Traiter les événements
      pastYearEvents.value = Array.isArray(recapData.events) ? recapData.events : []

      // Traiter les tâches : sans archive, aucune donnée (la diapositive est sautée)
      pastYearStats.value = Array.isArray(recapData.tasks?.tasks) ? recapData.tasks : null

      // Traiter la météo
      weatherDays.value = []
      if (recapData.weather) {
        weatherDays.value = Array.isArray(recapData.weather.days) ? recapData.weather.days : []
        averageTemp.value = Math.round(nombreFini(recapData.weather.averageTemp))
        rainyDays.value = compteurValide(recapData.weather.rainyDays)
        sunnyDays.value = compteurValide(recapData.weather.sunnyDays)
        weatherDescription.value = recapData.weather.description || ''
      }

    } catch (err) {
      error.value = 'Erreur lors du chargement des données du récapitulatif'
      console.error('Error fetching recap data:', err)
    } finally {
      isLoading.value = false
    }
  }

  return {
    // State
    pastYearEvents,
    pastYearStats,
    isLoading,
    error,

    // Weather stats
    averageTemp,
    rainyDays,
    sunnyDays,
    weatherDescription,
    weatherDays,
    weatherStats,

    // Getters
    totalEvents,
    totalTasksCreated,
    totalTasksCompleted,
    eventsByMonth,
    tasksByList,
    userStats,
    listStats,
    topUsersByTasks,
    topListsByTasks,

    // Actions
    fetchPastYearData
  }
})