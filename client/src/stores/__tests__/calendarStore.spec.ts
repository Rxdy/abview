import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useCalendarStore } from '../calendarStore'
import { calendarService } from '../../services/calendarService'

vi.mock('../../services/calendarService', () => ({
  calendarService: {
    getCalendarEvents: vi.fn(),
    getPastYearCalendarEvents: vi.fn(),
    getPastYearStats: vi.fn(),
    getPastYearWeatherStats: vi.fn(),
    getTasks: vi.fn(),
    getRecapData: vi.fn()
  }
}))

describe('useCalendarStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  describe('Store State Management', () => {
    it('should initialize with empty calendar events', () => {
      const store = useCalendarStore()
      expect(store.calendarEvents).toEqual([])
    })

    it('should store calendar events', () => {
      const store = useCalendarStore()
      const mockEvents = [
        { id: '1', title: 'Event 1', date: '2026-01-20' }
      ]

      store.calendarEvents = mockEvents
      expect(store.calendarEvents).toHaveLength(1)
    })

    it('should initialize with loading false', () => {
      const store = useCalendarStore()
      expect(store.loading).toBe(false)
    })

    it('should initialize with no error', () => {
      const store = useCalendarStore()
      expect(store.error).toBeNull()
    })
  })

  describe('Event Access', () => {
    it('should provide allEvents getter', () => {
      const store = useCalendarStore()
      const events = store.allEvents
      expect(Array.isArray(events)).toBe(true)
    })

    it('should keep multi-day calendar events active while the interval is still ongoing', () => {
      const store = useCalendarStore()
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-04-20T12:00:00Z'))

      store.calendarEvents = [{
        id: '805472o3nf47o3tckttqtep268',
        summary: 'Quentin et Julie Canaries☀️☀️',
        start: '2026-04-18T13:30:00+02:00',
        end: '2026-04-25T21:10:00+02:00',
        description: '',
        location: 'Lanzarote, 35340 Lanzarote, Las Palmas, Espagne'
      }]

      const events = store.allEvents
      expect(events.some(event => event.id === '805472o3nf47o3tckttqtep268')).toBe(true)

      vi.useRealTimers()
    })

    it('should provide pastYearStats', () => {
      const store = useCalendarStore()
      const stats = store.pastYearStats
      expect(typeof stats).toBe('object')
    })
  })

  describe('Past Event Filtering', () => {
    it('should hide events that have already ended', () => {
      const store = useCalendarStore()
      vi.useFakeTimers()
      // Set time to 17:30 (5:30 PM)
      vi.setSystemTime(new Date('2026-05-05T17:30:00'))

      store.calendarEvents = [{
        id: '1',
        summary: 'Past Event',
        start: '2026-05-05T08:00:00',
        end: '2026-05-05T17:00:00'  // Ended at 5 PM, current time is 5:30 PM
      }]

      const events = store.allEvents
      // Event should be filtered out because end time < current time
      expect(events.some(e => e.id === '1')).toBe(false)

      vi.useRealTimers()
    })

    it('should show events that are currently ongoing', () => {
      const store = useCalendarStore()
      vi.useFakeTimers()
      // Set time to 16:00 (4 PM)
      vi.setSystemTime(new Date('2026-05-05T16:00:00'))

      store.calendarEvents = [{
        id: '2',
        summary: 'Ongoing Event',
        start: '2026-05-05T14:00:00',
        end: '2026-05-05T18:00:00'  // Started at 2 PM, ends at 6 PM
      }]

      const events = store.allEvents
      // Event should be visible because current time is between start and end
      expect(events.some(e => e.id === '2')).toBe(true)

      vi.useRealTimers()
    })

    it('should show future events', () => {
      const store = useCalendarStore()
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-05-05T10:00:00'))

      store.calendarEvents = [{
        id: '3',
        summary: 'Future Event',
        start: '2026-05-05T18:00:00',
        end: '2026-05-05T20:00:00'
      }]

      const events = store.allEvents
      expect(events.some(e => e.id === '3')).toBe(true)

      vi.useRealTimers()
    })
  })

  describe('Actions (fetch)', () => {
    afterEach(() => {
      vi.useRealTimers()
      vi.mocked(calendarService.getCalendarEvents).mockReset()
    })

    it('fetchCalendarEvents stocke les événements et lastRefresh', async () => {
      const lastRefresh = new Date('2026-07-08T10:00:00Z')
      vi.mocked(calendarService.getCalendarEvents).mockResolvedValue({
        events: [{ id: 'e1', summary: 'Réunion', start: '2026-07-09T10:00:00' }],
        lastRefresh,
      })

      const store = useCalendarStore()
      await store.fetchCalendarEvents()

      expect(store.calendarEvents).toHaveLength(1)
      expect(store.lastRefresh).toEqual(lastRefresh)
    })

    it('fetchCalendarEvents garde les derniers événements en cas d’erreur', async () => {
      vi.mocked(calendarService.getCalendarEvents).mockRejectedValue(new Error('down'))

      const store = useCalendarStore()
      store.calendarEvents = [{ id: 'e1' }]
      await expect(store.fetchCalendarEvents()).rejects.toThrow('down')

      expect(store.calendarEvents).toEqual([{ id: 'e1' }])
    })

    it('panne de Google : l’écran garde ses événements, signale « hors ligne » et l’âge des données', async () => {
      const evenements = [{ id: 'e1', summary: 'Réunion', start: '2026-07-09T10:00:00' }]
      vi.mocked(calendarService.getCalendarEvents).mockResolvedValue({ events: evenements, lastRefresh: null })
      const store = useCalendarStore()
      await store.fetchAll()
      const reussite = store.derniereReussite
      expect(reussite).toBeInstanceOf(Date)
      expect(store.horsLigne).toBe(false)

      vi.mocked(calendarService.getCalendarEvents).mockRejectedValue(new Error('Google indisponible'))
      await store.fetchAll(true)

      expect(store.calendarEvents).toEqual(evenements)
      expect(store.error).toBe('Google indisponible')
      expect(store.horsLigne).toBe(true)
      expect(store.derniereReussite).toEqual(reussite)
    })

    it('retour du réseau : l’erreur disparaît sans rechargement de la page', async () => {
      vi.mocked(calendarService.getCalendarEvents).mockRejectedValue(new Error('down'))
      const store = useCalendarStore()
      store.calendarEvents = [{ id: 'e1' }]
      await store.fetchAll(true)
      expect(store.horsLigne).toBe(true)

      vi.mocked(calendarService.getCalendarEvents).mockResolvedValue({ events: [{ id: 'e2' }], lastRefresh: null })
      await store.fetchAll(true)

      expect(store.error).toBeNull()
      expect(store.horsLigne).toBe(false)
      expect(store.calendarEvents).toEqual([{ id: 'e2' }])
    })

    it('fetchAll charge tout et reset la progression quand les données changent', async () => {
      vi.mocked(calendarService.getCalendarEvents).mockResolvedValue({
        events: [],
        lastRefresh: null,
      })

      const store = useCalendarStore()
      await store.fetchAll()

      expect(store.loading).toBe(false)
      expect(store.error).toBeNull()

      // Deuxième appel avec les mêmes données : la branche « unchanged »
      await store.fetchAll()
      expect(store.error).toBeNull()
    })

    it('fetchAll stocke l’erreur si un sous-fetch lève', async () => {
      const store = useCalendarStore()
      // Les sous-fetchs attrapent leurs erreurs : on force un rejet direct
      store.fetchCalendarEvents = vi.fn().mockRejectedValue(new Error('fatal'))

      await store.fetchAll()

      expect(store.error).toBe('fatal')
      expect(store.loading).toBe(false)
    })

    it('startPolling relance fetchAll chaque minute', async () => {
      vi.useFakeTimers()
      const store = useCalendarStore()
      store.fetchAll = vi.fn().mockResolvedValue(undefined)

      store.startPolling()
      await vi.advanceTimersByTimeAsync(60 * 1000)

      expect(store.fetchAll).toHaveBeenCalledWith(true)
    })
  })

  describe('Getters placeholders', () => {
    it('pastYearEvents et pastYearStats retournent des valeurs vides', () => {
      const store = useCalendarStore()
      expect(store.pastYearEvents).toEqual([])
      expect(store.pastYearStats).toEqual({})
    })
  })

  describe('allEvents — cas limites', () => {
    it('filtre les événements sans date ou avec date invalide', () => {
      const store = useCalendarStore()
      store.calendarEvents = [
        { id: 'no-date', summary: 'Sans date' },
        { id: 'bad-date', summary: 'Date pourrie', start: 'not-a-date' },
      ]

      expect(store.allEvents).toEqual([])
    })

    it('étend les événements all-day (date seule) jusqu’au lendemain', () => {
      const store = useCalendarStore()
      const today = new Date()
      const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
      store.calendarEvents = [{ id: 'allday', summary: 'Férié', start: todayStr }]

      // Sans extension au lendemain, un all-day d'aujourd'hui serait déjà « fini »
      expect(store.allEvents.map((e) => e.id)).toContain('allday')
    })

    it('retombe sur la date de début si la date de fin est invalide', () => {
      const store = useCalendarStore()
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
      store.calendarEvents = [
        { id: 'bad-end', summary: 'Fin invalide', start: tomorrow.toISOString(), end: 'nawak' },
      ]

      expect(store.allEvents.map((e) => e.id)).toContain('bad-end')
    })

    it('marque les anniversaires avec le type birthday', () => {
      const store = useCalendarStore()
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
      store.calendarEvents = [
        { id: 'bday', summary: 'Anniversaire Julie', start: tomorrow.toISOString() },
      ]

      const bday = store.allEvents.find((e) => e.id === 'bday')
      expect(bday?.type).toBe('birthday')
    })

    it('sépare le poste du prénom pour un poste publié par planning-relay', () => {
      const store = useCalendarStore()
      const demain = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
      store.calendarEvents = [
        { id: 'c1', summary: 'Charlène — Matin', start: demain, categorie: 'travail' },
        { id: 'c2', summary: 'Charlène — Nuit (modifié)', start: demain, categorie: 'travail' },
        { id: 'r1', summary: 'Léa — Garage', start: demain, categorie: null },
      ]

      const parId = (id: string) => store.allEvents.find((e) => e.id === id)
      expect([parId('c1')?.title, parId('c1')?.shift]).toEqual(['Charlène', 'Matin'])
      expect([parId('c2')?.title, parId('c2')?.shift]).toEqual(['Charlène (modifié)', 'Nuit'])
      // Hors catégorie travail, le titre reste tel quel
      expect([parId('r1')?.title, parId('r1')?.shift]).toEqual(['Léa — Garage', undefined])
    })

    it('redonne son badge à la poubelle publiée par planning-relay', () => {
      const store = useCalendarStore()
      const demain = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
      store.calendarEvents = [
        { id: 'p1', summary: 'Poubelle — Noire', start: demain, end: demain, categorie: 'poubelle' },
        { id: 'p2', summary: 'Noire de monde', start: demain, end: demain, categorie: null },
      ]

      const poubelle = store.allEvents.find((e) => e.id === 'p1')
      expect(poubelle?.type).toBe('noire')
      expect(poubelle?.title).toBe('Poubelle')
      expect(store.allEvents.find((e) => e.id === 'p2')?.type).toBe('default')
    })
  })

  describe('Stabilité de l\'agenda affiché', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    it('rend la même référence tant que le contenu ne change pas', async () => {
      const store = useCalendarStore()
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-05-05T10:00:00'))
      const evenement = { id: 'a', summary: 'Rdv', start: '2026-05-05T14:00:00', end: '2026-05-05T15:00:00' }
      vi.mocked(calendarService.getCalendarEvents).mockResolvedValue({ events: [evenement] } as any)

      await store.fetchAll()
      const avant = store.allEvents
      const tableauAvant = store.calendarEvents
      await store.fetchAll(true)

      expect(store.calendarEvents).toBe(tableauAvant)
      expect(store.allEvents).toBe(avant)
    })

    it('retire un événement terminé au tour de relève suivant, sans nouvelle donnée', async () => {
      const store = useCalendarStore()
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-05-05T16:30:00'))
      const evenement = { id: 'a', summary: 'Rdv', start: '2026-05-05T16:00:00', end: '2026-05-05T17:00:00' }
      vi.mocked(calendarService.getCalendarEvents).mockResolvedValue({ events: [evenement] } as any)

      await store.fetchAll()
      expect(store.allEvents.some((e) => e.id === 'a')).toBe(true)

      vi.setSystemTime(new Date('2026-05-05T17:01:00'))
      await store.fetchAll(true)

      expect(store.allEvents.some((e) => e.id === 'a')).toBe(false)
    })
  })
})
