import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useAnnualRecapStore } from '../annualRecapStore'
import { calendarService } from '@/services/calendarService'

vi.mock('@/services/calendarService', () => ({ calendarService: { getRecapData: vi.fn() } }))

const recap = vi.mocked(calendarService.getRecapData)

describe('annualRecapStore (cas limites)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    recap.mockReset()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('regroupe plusieurs événements du même mois ensemble', () => {
    const store = useAnnualRecapStore()
    store.pastYearEvents = [
      { id: 'a', summary: 'A', start: '2026-03-02T10:00:00', end: '', description: '', location: '' },
      { id: 'b', summary: 'B', start: '2026-03-20T10:00:00', end: '', description: '', location: '' },
      { id: 'c', summary: 'C', start: '2026-07-14', end: '', description: '', location: '' },
    ]

    expect(store.eventsByMonth[2]!.map((e) => e.id)).toEqual(['a', 'b'])
    expect(store.eventsByMonth[6]!.map((e) => e.id)).toEqual(['c'])
  })

  it('une liste sans tâche créée a un taux de réussite de 0 (pas de division par zéro)', () => {
    const store = useAnnualRecapStore()
    store.pastYearStats = {
      year: 2026,
      tasks: [
        { listId: 'l1', listTitle: 'Vide', created: 0, completed: 0 },
        { listId: 'l2', listTitle: 'Courses', created: 4, completed: 3 },
      ],
      userStats: [],
      listStats: [],
    }

    expect(store.tasksByList.map((t) => [t.listTitle, t.completionRate])).toEqual([['Courses', 75], ['Vide', 0]])
  })

  it('à égalité de tâches, la liste la mieux réussie passe devant', () => {
    const store = useAnnualRecapStore()
    store.pastYearStats = {
      year: 2026,
      tasks: [
        { listId: 'l1', listTitle: 'Moyenne', created: 10, completed: 5 },
        { listId: 'l2', listTitle: 'Parfaite', created: 10, completed: 10 },
      ],
      userStats: [],
      listStats: [],
    }
    expect(store.tasksByList.map((t) => t.listTitle)).toEqual(['Parfaite', 'Moyenne'])
  })

  it('des statistiques sans détail par personne ni par liste donnent des listes vides', () => {
    const store = useAnnualRecapStore()
    store.pastYearStats = { year: 2026, tasks: [] } as never

    expect(store.topUsersByTasks).toEqual([])
    expect(store.topListsByTasks).toEqual([])
  })

  it('sans statistiques du tout : tout est vide ou à zéro', () => {
    const store = useAnnualRecapStore()
    expect(store.totalTasksCreated).toBe(0)
    expect(store.totalTasksCompleted).toBe(0)
    expect(store.tasksByList).toEqual([])
    expect(store.topUsersByTasks).toEqual([])
    expect(store.weatherStats).toBeNull()
  })

  it('météo : le jour le plus froid, le plus chaud et le plus pluvieux se trouvent quel que soit l’ordre', () => {
    const store = useAnnualRecapStore()
    store.weatherDays = [
      { date: '2026-01-01', temp: 10, precip: 0, isRainy: false, isSunny: true },
      { date: '2026-01-02', temp: 5, precip: 2, isRainy: true, isSunny: false },
      { date: '2026-01-03', temp: 20, precip: 1, isRainy: true, isSunny: false },
      { date: '2026-01-04', temp: 12, precip: 0.5, isRainy: false, isSunny: true },
    ]

    const stats = store.weatherStats!
    expect(stats.coldestDay.date).toBe('2026-01-02')
    expect(stats.hottestDay.date).toBe('2026-01-03')
    expect(stats.rainiestDay.date).toBe('2026-01-02')
    expect(stats.totalDays).toBe(4)
    expect(stats.averageTemp).toBeCloseTo(11.75)
    expect(stats.rainyDays).toBe(2)
    expect(stats.sunnyDays).toBe(2)
  })

  it('fetchPastYearData : une réponse sans météo ne laisse aucune valeur inventée', async () => {
    recap.mockResolvedValue({ events: [], tasks: null })
    const store = useAnnualRecapStore()
    await store.fetchPastYearData()

    expect(store.error).toBeNull()
    expect(store.weatherDays).toEqual([])
    expect(store.averageTemp).toBe(0)
    expect(store.weatherStats).toBeNull()
    expect(store.pastYearStats).toBeNull()
  })

  it('fetchPastYearData : une météo partielle reste vide, sans valeur inventée', async () => {
    recap.mockResolvedValue({ events: [{ id: 'e', summary: 'x', start: '2026-02-01', end: '', description: '', location: '' }], weather: {} })
    const store = useAnnualRecapStore()
    await store.fetchPastYearData()

    expect(store.totalEvents).toBe(1)
    expect(store.averageTemp).toBe(0)
    expect(store.rainyDays).toBe(0)
    expect(store.sunnyDays).toBe(0)
    expect(store.weatherDescription).toBe('')
  })

  it('fetchPastYearData : le serveur en panne donne un message et libère le chargement', async () => {
    recap.mockRejectedValue(new Error('HTTP error! status: 500'))
    const store = useAnnualRecapStore()
    await store.fetchPastYearData()

    expect(store.error).toMatch(/Erreur lors du chargement/)
    expect(store.isLoading).toBe(false)
  })
})
