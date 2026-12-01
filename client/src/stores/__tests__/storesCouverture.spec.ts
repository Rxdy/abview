import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useErrorStore } from '../errorStore'
import { useProgressStore } from '../progressStore'
import { tasksService } from '../../services/tasksService'
import { weatherService } from '../../services/weatherService'
import { calendarService } from '../../services/calendarService'

vi.mock('../../services/tasksService', () => ({ tasksService: { getTasks: vi.fn(), updateTask: vi.fn() } }))
vi.mock('../../services/weatherService', () => ({ weatherService: { getWeather: vi.fn() } }))
vi.mock('../../services/calendarService', () => ({
  calendarService: { getHoraires: vi.fn(), getCalendarEvents: vi.fn(), getRecapData: vi.fn() },
}))
vi.mock('../../utils/nouvelleVersion', () => ({ rechargerSiNouvelleVersion: vi.fn().mockResolvedValue(false) }))

describe('errorStore', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('getErrorMessage : une clé vide revient telle quelle (aucune traduction à donner)', () => {
    expect(useErrorStore().getErrorMessage('')).toBe('')
  })
})

describe('progressStore : un rechargement à la fois', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(weatherService.getWeather).mockResolvedValue({ weather: null, lastRefresh: null })
    vi.mocked(calendarService.getHoraires).mockResolvedValue({ horaires: [], lastRefresh: null })
    vi.mocked(calendarService.getCalendarEvents).mockResolvedValue({ events: [], lastRefresh: null })
  })

  it('un second appel pendant un rechargement est ignoré', async () => {
    let finir!: (v: { tasks: never[]; lastRefresh: null }) => void
    vi.mocked(tasksService.getTasks).mockReturnValue(new Promise((r) => (finir = r)))
    const store = useProgressStore()

    const premier = store.actualiser()
    await store.actualiser() // revient aussitôt : le premier n'est pas fini
    expect(tasksService.getTasks).toHaveBeenCalledTimes(1)
    expect(store.enCours).toBe(true)

    finir({ tasks: [], lastRefresh: null })
    await premier
    expect(store.enCours).toBe(false)
  })
})
