import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAnnualRecapStore } from '../annualRecapStore'
import { calendarService } from '../../services/calendarService'

vi.mock('../../services/calendarService', () => ({
  calendarService: { getRecapData: vi.fn() },
}))

const recap = (surcharge: Record<string, unknown>) => ({
  year: 2026,
  tasks: null,
  events: [],
  weather: { days: [{ date: '2026-01-01', temp: 3, isRainy: false, isSunny: true }], averageTemp: 12.4, rainyDays: 80, sunnyDays: 150, description: 'tempéré' },
  ...surcharge,
})

describe('annualRecapStore : données du récap', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(calendarService.getRecapData).mockReset()
  })

  it('garde une archive valide telle quelle', async () => {
    vi.mocked(calendarService.getRecapData).mockResolvedValue(recap({}) as never)
    const store = useAnnualRecapStore()
    await store.fetchPastYearData()
    expect(store.averageTemp).toBe(12)
    expect(store.rainyDays).toBe(80)
    expect(store.sunnyDays).toBe(150)
  })

  it('garde une température moyenne négative (hiver)', async () => {
    vi.mocked(calendarService.getRecapData).mockResolvedValue(
      recap({ weather: { days: [], averageTemp: -4.6, rainyDays: 1, sunnyDays: 1 } }) as never
    )
    const store = useAnnualRecapStore()
    await store.fetchPastYearData()
    expect(store.averageTemp).toBe(-5)
  })

  it('remplace les nombres absurdes par 0 au lieu d’afficher NaN ou une valeur négative', async () => {
    vi.mocked(calendarService.getRecapData).mockResolvedValue(
      recap({ weather: { days: [], averageTemp: 'abc', rainyDays: -3, sunnyDays: Number.NaN } }) as never
    )
    const store = useAnnualRecapStore()
    await store.fetchPastYearData()
    expect(store.averageTemp).toBe(0)
    expect(store.rainyDays).toBe(0)
    expect(store.sunnyDays).toBe(0)
  })

  it('ignore des statistiques de tâches mal formées plutôt que de planter au rendu', async () => {
    vi.mocked(calendarService.getRecapData).mockResolvedValue(recap({ tasks: {} }) as never)
    const store = useAnnualRecapStore()
    await store.fetchPastYearData()
    expect(store.totalTasksCreated).toBe(0)
    expect(store.totalTasksCompleted).toBe(0)
  })

  it('compte 0 pour une liste dont le total est absent ou négatif', async () => {
    vi.mocked(calendarService.getRecapData).mockResolvedValue(
      recap({ tasks: { tasks: [{ created: 10, completed: 4 }, { created: undefined, completed: -2 }], userStats: [], listStats: [] } }) as never
    )
    const store = useAnnualRecapStore()
    await store.fetchPastYearData()
    expect(store.totalTasksCreated).toBe(10)
    expect(store.totalTasksCompleted).toBe(4)
  })

  it('ignore des listes mal formées plutôt que de planter', async () => {
    vi.mocked(calendarService.getRecapData).mockResolvedValue(
      recap({ events: 'pas une liste', weather: { days: 'pas une liste', averageTemp: 10, rainyDays: 1, sunnyDays: 1 } }) as never
    )
    const store = useAnnualRecapStore()
    await store.fetchPastYearData()
    expect(store.error).toBeNull()
    expect(store.totalEvents).toBe(0)
    expect(store.weatherStats).toBeNull()
  })
})
